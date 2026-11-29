// The hosted playground: the same engine as the local app, running entirely in the browser.
// Content is never sent anywhere; decks are kept in this browser's storage.
import { validateSpec, validateDeck } from '../src/schema.js';
import { compileDeck } from '../src/compile.js';
import { outlineFromText } from '../src/outline.js';
import { extractText } from '../src/extract.js';
import { exportPptx } from '../src/export.js';
import { TEMPLATES, validateTemplate } from '../src/templates.js';
import { templateFromId, describeStyles } from '../src/styles.js';
import { buildDeck } from '../src/choose.js';
import { SAMPLE } from '../src/sample.js';
import { httpError } from '../src/errors.js';

const randomId = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => b.toString(16).padStart(2, '0')).join('');
const safeName = (title) => `${title.replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 80) || 'deck'}.pptx`;

export function createApi(storage) {
  const read = (key) => {
    try {
      return JSON.parse(storage.getItem(`vizz.${key}`) ?? '[]');
    } catch {
      return [];
    }
  };
  const write = (key, value) => {
    try {
      storage.setItem(`vizz.${key}`, JSON.stringify(value));
    } catch {
      throw httpError(507, 'Browser storage is full. Delete an old deck or use smaller images.');
    }
  };

  const store = {
    async listTemplates() {
      return [...TEMPLATES, ...read('templates')];
    },
    async getTemplate(id) {
      const found = (await store.listTemplates()).find((t) => t.id === id) ?? templateFromId(id);
      if (!found) throw httpError(404, 'Template not found');
      return found;
    },
  };
  const deckById = (id) => {
    const found = read('decks').find((d) => d.id === id);
    if (!found) throw httpError(404, 'Deck not found in this browser');
    return found;
  };
  function create(deck) {
    const saved = { ...validateDeck(deck), id: `d-${randomId()}`, revision: 1, updatedAt: new Date().toISOString() };
    write('decks', [saved, ...read('decks')]);
    return saved;
  }

  async function api(method, path, body = {}) {
    const [resource, id] = path.split('/');
    if (resource === 'templates') {
      if (method === 'GET') return store.listTemplates();
      if (method === 'POST') {
        const clean = validateTemplate(body);
        write('templates', [...read('templates').filter((t) => t.id !== clean.id), clean]);
        return clean;
      }
      if (method === 'DELETE') {
        write('templates', read('templates').filter((t) => t.id !== id));
        return {};
      }
    }
    if (resource === 'styles') return describeStyles();
    if (resource === 'preview') {
      if (body.template) return compileDeck(validateSpec(SAMPLE), validateTemplate(body.template));
      return buildDeck(store, SAMPLE, body);
    }
    if (resource === 'decks') {
      if (!id && method === 'GET') return read('decks').map((d) => ({ id: d.id, title: d.title, updatedAt: d.updatedAt, slides: d.slides.length }));
      if (!id && method === 'POST') {
        const spec = body.spec ?? outlineFromText(String(body.text ?? ''), { filename: String(body.filename ?? ''), title: String(body.title ?? '') });
        return create(await buildDeck(store, spec, body));
      }
      if (method === 'GET') return deckById(id);
      if (method === 'PUT') {
        const current = deckById(id);
        if (body.revision !== current.revision) throw httpError(409, 'This deck was changed in another tab. Reload before saving.');
        const saved = { ...validateDeck(body), id, revision: current.revision + 1, updatedAt: new Date().toISOString() };
        write('decks', [saved, ...read('decks').filter((d) => d.id !== id)]);
        return saved;
      }
      if (method === 'DELETE') {
        write('decks', read('decks').filter((d) => d.id !== id));
        return {};
      }
    }
    if (resource === 'extract') {
      const bytes = Uint8Array.from(atob(String(body.base64 ?? '')), (c) => c.charCodeAt(0));
      return { text: await extractText(String(body.filename ?? ''), bytes) };
    }
    if (resource === 'chatgpt' && method === 'GET') return { connected: false, models: [] };
    if (resource === 'claude' && method === 'GET') return { connected: false, hint: '' };
    if (resource === 'ai') return { cli: {}, keys: {}, local: { running: false, models: [] } };
    throw httpError(400, 'AI features need Vizz running on your computer');
  }

  async function exportDeck(id) {
    const deck = deckById(id);
    return { name: safeName(deck.title), data: await exportPptx(deck, 'arraybuffer') };
  }

  return { api, exportDeck };
}

export const hosted = true;

// In a browser, use its own storage. Tests create their own.
const browser = typeof window === 'undefined' ? null : createApi(window.localStorage);
export const api = (...args) => browser.api(...args);

export async function download(id) {
  const { name, data } = await browser.exportDeck(id);
  const url = URL.createObjectURL(new Blob([data], { type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' }));
  const link = Object.assign(document.createElement('a'), { href: url, download: name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
