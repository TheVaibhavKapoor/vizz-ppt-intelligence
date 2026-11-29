import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { validateSpec } from './schema.js';
import { outlineFromText } from './outline.js';
import { buildDeck } from './choose.js';
import { PALETTES, DECK_STYLES } from './styles.js';
import { exportPptx } from './export.js';
import { SLIDE_FORMAT, WRITING_RULES } from './format.js';
import { playbook, ROLES } from './playbooks.js';

export const fileName = (title) => `${title.replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 80) || 'deck'}.pptx`;

const object = (properties = {}, required = []) => ({ type: 'object', properties, required });
const string = { type: 'string' };
const deckArg = { type: 'object', description: 'Slide description; call slide_format first' };

/** Model Context Protocol server: lets the user's own AI tool build decks in this app. */
export function createMcpHandler(store, { url = 'http://localhost:4321' } = {}) {
  const summary = (d) => ({ id: d.id, title: d.title, slides: d.slides.length, editUrl: `${url}/#deck/${d.id}` });
  const build = (spec, choice) => buildDeck(store, spec, choice);
  const look = {
    templateId: { type: 'string' },
    color: { type: 'string', description: `One of ${PALETTES.map((p) => p.id).join(', ')}` },
    deckStyle: { type: 'string', description: `One of ${DECK_STYLES.map((s) => s.id).join(', ')}` },
  };

  const tools = [
    {
      name: 'slide_format', description: 'How to describe slides, with writing rules and the playbook for a presentation style. Call before creating a deck.',
      inputSchema: object({ deckStyle: string }),
      run: (a) => [WRITING_RULES, ...ROLES.map((role) => playbook(a.deckStyle || 'advisory', role)), SLIDE_FORMAT].join('\n\n'),
    },
    {
      name: 'list_templates', description: 'Built-in and custom brand templates', inputSchema: object(),
      run: async () => (await store.listTemplates()).map(({ id, name, description }) => ({ id, name, description })),
    },
    {
      name: 'create_deck', description: 'Create an editable deck. Returns its id and the address of the editor.',
      inputSchema: object({ deck: deckArg, ...look }, ['deck']),
      run: async (a) => summary(await store.createDeck(await build(a.deck, a))),
    },
    {
      name: 'get_deck', description: 'Read a deck, including edits the user made in the editor (images are omitted)',
      inputSchema: object({ id: string }, ['id']),
      run: async (a) => {
        const d = await store.getDeck(a.id);
        return { ...d, slides: d.slides.map((s) => ({ ...s, elements: s.elements.map((e) => (e.type === 'image' ? { ...e, data: '(image)' } : e)) })) };
      },
    },
    {
      name: 'update_deck', description: 'Replace all slides of a deck from a new slide description. Overwrites manual edits, so ask the user first.',
      inputSchema: object({ id: string, deck: deckArg, templateId: string }, ['id', 'deck']),
      run: async (a) => {
        const current = await store.getDeck(a.id);
        const next = await build(a.deck, { templateId: a.templateId || current.templateId });
        return summary(await store.saveDeck(a.id, { ...next, revision: current.revision }));
      },
    },
    {
      name: 'export_pptx', description: 'Save a deck as an editable PowerPoint file and return its path',
      inputSchema: object({ id: string }, ['id']),
      run: async (a) => {
        const deck = await store.getDeck(a.id);
        await mkdir(store.exports, { recursive: true });
        const path = join(store.exports, `${deck.id}-${fileName(deck.title)}`);
        await writeFile(path, await exportPptx(deck));
        return { path };
      },
    },
    {
      name: 'design_from_content', description: 'Turn raw text, notes or tab-separated tables into a designed deck of charts and infographics',
      inputSchema: object({ content: string, title: string, ...look }, ['content']),
      run: async (a) => summary(await store.createDeck(await build(outlineFromText(String(a.content ?? ''), { title: a.title ?? '' }), a))),
    },
  ];

  return async function handle(message) {
    const { id, method, params = {} } = message ?? {};
    if (id === undefined || id === null) return null; // notification
    const ok = (result) => ({ jsonrpc: '2.0', id, result });
    const fail = (code, text) => ({ jsonrpc: '2.0', id, error: { code, message: text } });
    if (method === 'initialize') {
      return ok({ protocolVersion: params.protocolVersion || '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'vizz', version: '0.2.0' } });
    }
    if (method === 'ping') return ok({});
    if (method === 'tools/list') return ok({ tools: tools.map(({ run, ...t }) => t) });
    if (method === 'tools/call') {
      const tool = tools.find((t) => t.name === params.name);
      if (!tool) return fail(-32602, `Unknown tool ${params.name}`);
      try {
        const value = await tool.run(params.arguments ?? {});
        return ok({ content: [{ type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value) }] });
      } catch (e) {
        return ok({ content: [{ type: 'text', text: e.message }], isError: true });
      }
    }
    return fail(-32601, `Unknown method ${method}`);
  };
}
