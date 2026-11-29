import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { validateSpec } from './schema.js';
import { validateTemplate } from './templates.js';
import { compileDeck } from './compile.js';
import { outlineFromText } from './outline.js';
import { extractText } from './extract.js';
import { exportPptx } from './export.js';
import { generateSpec, findCommand } from './ai.js';
import { fileName } from './mcp.js';
import { httpError } from './store.js';
import { localStatus } from './local.js';
import { PALETTES, DECK_STYLES } from './styles.js';
import { chooseTemplate, buildDeck } from './choose.js';
import { connect, connectStatus } from './connect.js';

const PUBLIC = new URL('../public/', import.meta.url);
const STATIC = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/app.js': ['app.js', 'text/javascript; charset=utf-8'],
  '/render.js': ['render.js', 'text/javascript; charset=utf-8'],
  '/icons.js': ['icons.js', 'text/javascript; charset=utf-8'],
  '/style.css': ['style.css', 'text/css; charset=utf-8'],
  '/favicon.png': ['../assets/favicon.png', 'image/png'],
};
const MAX_BODY = 25 * 1024 * 1024;
const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;

const SAMPLE = {
  title: 'Distribution performance review',
  slides: [
    { type: 'title', title: 'Distribution performance review', subtitle: 'Regional service levels and cost to serve' },
    {
      type: 'exhibit',
      title: 'On-time delivery rose most in the East, up 10 points',
      kicker: 'Regional service levels',
      source: 'Illustrative operations data',
      panels: [
        { kind: 'dumbbell', title: 'On-time delivery by region', labels: ['East', 'North', 'West'], before: [82, 89, 92], after: [92, 94, 95], unit: '%' },
        { kind: 'databars', title: 'Latest operating metrics', rows: [['Region', 'On time', 'Cost per order'], ['East', '92%', '$4.90'], ['North', '94%', '$4.30'], ['West', '95%', '$4.10']] },
      ],
      insights: ['All three regions improved on-time delivery.', 'East still had the highest cost per order at $4.90.'],
    },
  ],
};

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw httpError(413, 'That request is too large');
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
  } catch {
    throw httpError(400, 'The request was not valid JSON');
  }
}

export function createServer({ store, generate = generateSpec }) {
  let busy = false;
  const fromSpec = async (spec, choice) => store.createDeck(await buildDeck(store, spec, choice));

  async function api(method, path, req) {
    const body = method === 'POST' || method === 'PUT' ? await readBody(req) : {};
    const [resource, id, extra] = path.split('/').slice(2);
    if (resource === 'templates') {
      if (method === 'GET' && !id) return store.listTemplates();
      if (method === 'POST' && !id) return store.saveTemplate(body);
      if (method === 'DELETE' && id) { await store.deleteTemplate(id); return {}; }
    }
    if (resource === 'preview' && method === 'POST') {
      if (body.template) return compileDeck(validateSpec(SAMPLE), validateTemplate(body.template));
      return buildDeck(store, SAMPLE, body);
    }
    if (resource === 'styles' && method === 'GET') {
      return {
        palettes: PALETTES.map(({ id, name, colors }) => ({ id, name, primary: colors.primary, accent: colors.accent })),
        styles: DECK_STYLES.map(({ id, group, name, description }) => ({ id, group, name, description })),
      };
    }
    if (resource === 'connect') {
      if (method === 'GET') return connectStatus();
      if (method === 'POST') return connect(String(body.tool ?? ''));
    }
    if (resource === 'decks') {
      if (!id && method === 'GET') return store.listDecks();
      if (!id && method === 'POST') {
        const spec = body.spec ?? outlineFromText(String(body.text ?? ''), { filename: String(body.filename ?? ''), title: String(body.title ?? '') });
        return fromSpec(spec, body);
      }
      if (id && !extra && method === 'GET') return store.getDeck(id);
      if (id && !extra && method === 'PUT') return store.saveDeck(id, body);
      if (id && !extra && method === 'DELETE') { await store.deleteDeck(id); return {}; }
      if (id && extra === 'pptx' && method === 'GET') {
        const deck = await store.getDeck(id);
        return { file: await exportPptx(deck), name: fileName(deck.title) };
      }
    }
    if (resource === 'extract' && method === 'POST') {
      return { text: await extractText(String(body.filename ?? ''), Buffer.from(String(body.base64 ?? ''), 'base64')) };
    }
    if (resource === 'ai' && method === 'GET') {
      return {
        local: await localStatus(),
        cli: { claudeAllowed: process.env.VIZZ_ENABLE_CLAUDE_CLI === '1', claude: !!findCommand('claude'), codex: !!findCommand('codex') },
        keys: { anthropic: !!process.env.ANTHROPIC_API_KEY, openai: !!process.env.OPENAI_API_KEY },
      };
    }
    if (resource === 'generate' && method === 'POST') {
      await chooseTemplate(store, body);
      if (busy) throw httpError(429, 'A deck is already being generated. Wait for it to finish.');
      busy = true;
      try {
        const { report, ...spec } = await generate(body);
        const deck = await fromSpec(spec, body);
        return report ? { ...deck, report } : deck;
      } finally {
        busy = false;
      }
    }
    throw httpError(404, 'Not found');
  }

  return http.createServer(async (req, res) => {
    res.setHeader('x-content-type-options', 'nosniff');
    res.setHeader('referrer-policy', 'no-referrer');
    res.setHeader('content-security-policy', "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'");
    const send = (status, type, data, headers = {}) => { res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store', ...headers }); res.end(data); };
    try {
      // Only this computer's own pages may talk to the app: it can start AI tools.
      const host = req.headers.host ?? '';
      if (!LOCAL_HOST.test(host)) throw httpError(403, 'Open the app through localhost');
      const origin = req.headers.origin;
      if (origin && origin !== `http://${host}`) throw httpError(403, 'Requests from other websites are blocked');
      if (req.headers['sec-fetch-site'] === 'cross-site' && req.url.startsWith('/api/')) throw httpError(403, 'Requests from other websites are blocked');
      if ((req.method === 'POST' || req.method === 'PUT') && !req.headers['content-type']?.startsWith('application/json')) throw httpError(415, 'Send JSON');
      const path = req.url.split('?')[0];
      if (path.startsWith('/api/')) {
        const result = await api(req.method, path, req);
        if (result?.file) {
          const ascii = result.name.replace(/[^\x20-\x7e]/g, '_').replace(/"/g, '');
          return send(200, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', result.file, {
            'content-disposition': `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(result.name)}`,
          });
        }
        return send(200, 'application/json', JSON.stringify(result));
      }
      const file = Object.hasOwn(STATIC, path) && req.method === 'GET' ? STATIC[path] : null;
      if (!file) throw httpError(404, 'Not found');
      return send(200, file[1], await readFile(fileURLToPath(new URL(file[0], PUBLIC))));
    } catch (e) {
      const status = e.status ?? (/^(Slide \d+:|A deck |Template |Color |Add some)/.test(e.message) ? 400 : 500);
      if (status === 500) console.error(e);
      return send(status, 'application/json', JSON.stringify({ error: e.message }));
    }
  });
}
