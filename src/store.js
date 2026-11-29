import { mkdir, readFile, writeFile, rename, readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { validateDeck } from './schema.js';
import { TEMPLATES, validateTemplate } from './templates.js';
import { templateFromId } from './styles.js';

export const httpError = (status, message) => Object.assign(new Error(message), { status });

const DECK_ID = /^d-[a-f0-9]{12}$/;
const TEMPLATE_ID = /^custom-[a-z0-9-]+$/;

/** Decks and brand templates kept as JSON files in one folder. */
export function createStore(root) {
  const decks = join(root, 'decks');
  const templates = join(root, 'templates');
  const exports = join(root, 'exports');

  async function write(dir, id, value) {
    await mkdir(dir, { recursive: true });
    const temp = join(dir, `${id}.${randomBytes(4).toString('hex')}.tmp`);
    await writeFile(temp, JSON.stringify(value));
    await rename(temp, join(dir, `${id}.json`));
  }
  const read = async (dir, id) => JSON.parse(await readFile(join(dir, `${id}.json`), 'utf8'));
  async function readAll(dir) {
    const names = await readdir(dir).catch(() => []);
    const items = await Promise.all(names.filter((n) => n.endsWith('.json')).map((n) => read(dir, n.slice(0, -5)).catch(() => null)));
    return items.filter(Boolean);
  }

  const store = {
    root,
    exports,
    async getDeck(id) {
      if (!DECK_ID.test(id)) throw httpError(404, 'Deck not found');
      return read(decks, id).catch(() => { throw httpError(404, 'Deck not found'); });
    },
    async createDeck(deck) {
      const id = `d-${randomBytes(6).toString('hex')}`;
      const saved = { ...validateDeck(deck), id, revision: 1, updatedAt: new Date().toISOString() };
      await write(decks, id, saved);
      return saved;
    },
    async saveDeck(id, deck) {
      const current = await store.getDeck(id);
      if (deck?.revision !== current.revision) throw httpError(409, 'This deck was changed elsewhere. Reload it before saving.');
      const saved = { ...validateDeck(deck), id, revision: current.revision + 1, updatedAt: new Date().toISOString() };
      await write(decks, id, saved);
      return saved;
    },
    async listDecks() {
      const all = await readAll(decks);
      return all
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .map((d) => ({ id: d.id, title: d.title, updatedAt: d.updatedAt, slides: d.slides.length }));
    },
    async deleteDeck(id) {
      await store.getDeck(id);
      await rm(join(decks, `${id}.json`));
    },
    async listTemplates() {
      return [...TEMPLATES, ...(await readAll(templates))];
    },
    async getTemplate(id) {
      const found = (await store.listTemplates()).find((t) => t.id === id) ?? templateFromId(id);
      if (!found) throw httpError(404, 'Template not found');
      return found;
    },
    async saveTemplate(raw) {
      const clean = validateTemplate(raw);
      await write(templates, clean.id, clean);
      return clean;
    },
    async deleteTemplate(id) {
      if (!TEMPLATE_ID.test(id)) throw httpError(404, 'Only your own templates can be deleted');
      await rm(join(templates, `${id}.json`)).catch(() => { throw httpError(404, 'Template not found'); });
    },
  };
  return store;
}
