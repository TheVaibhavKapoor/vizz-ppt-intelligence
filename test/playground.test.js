import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import JSZip from 'jszip';
import { createApi } from '../playground/api.js';
import { buildSite } from '../scripts/build-site.js';

const content = '# Review\n## Sales\n| Region | Sales |\n|---|---|\n| North | 40 |\n| South | 25 |';

function memory() {
  const map = new Map();
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k) };
}

test('the playground creates, lists, saves and deletes decks without a server', async () => {
  const { api } = createApi(memory());
  const deck = await api('POST', 'decks', { text: content, color: 'navy', deckStyle: 'advisory' });
  assert.ok(deck.slides.length >= 3);
  assert.equal((await api('GET', 'decks'))[0].id, deck.id);
  const saved = await api('PUT', `decks/${deck.id}`, { ...deck, title: 'New' });
  assert.equal(saved.revision, 2);
  await assert.rejects(api('PUT', `decks/${deck.id}`, deck), { status: 409 });
  await api('DELETE', `decks/${deck.id}`);
  assert.deepEqual(await api('GET', 'decks'), []);
});

test('the playground offers styles, previews, brand templates and attachments', async () => {
  const { api } = createApi(memory());
  const options = await api('GET', 'styles');
  assert.ok(options.styles.length >= 10 && options.palettes.length >= 8);
  assert.ok((await api('POST', 'preview', { color: 'teal', deckStyle: 'storyline' })).slides.length);
  const brand = await api('POST', 'templates', { name: 'Acme', colors: { primary: '#112233' } });
  assert.ok((await api('GET', 'templates')).some((t) => t.id === brand.id));
  const text = await api('POST', 'extract', { filename: 'a.md', base64: Buffer.from('# Hi ₹').toString('base64') });
  assert.equal(text.text, '# Hi ₹');
  assert.deepEqual((await api('GET', 'ai')).local, { running: false, models: [] });
  await assert.rejects(api('POST', 'generate', {}), /on your computer/);
});

test('the playground exports a real PowerPoint file', async () => {
  const { api, exportDeck } = createApi(memory());
  const deck = await api('POST', 'decks', { text: content });
  const { name, data } = await exportDeck(deck.id);
  assert.match(name, /\.pptx$/);
  assert.ok((await JSZip.loadAsync(data)).file('ppt/slides/slide1.xml'));
});

test('a full browser storage gives a clear message', async () => {
  const full = { ...memory(), setItem: () => { throw new Error('QuotaExceededError'); } };
  await assert.rejects(createApi(full).api('POST', 'decks', { text: content }), /storage is full/i);
});

test('the built website is self-contained and uses only browser code', async (t) => {
  const out = await mkdtemp(join(tmpdir(), 'vizz-site-'));
  t.after(() => rm(out, { recursive: true, force: true }));
  await buildSite(out);
  for (const page of ['index.html', 'workspace.html']) {
    const html = await readFile(join(out, page), 'utf8');
    assert.doesNotMatch(html, /(src|href)="\//, 'paths must be relative');
    assert.doesNotMatch(html, /https?:\/\/(?!github\.com)/);
    assert.match(html, /Content-Security-Policy/);
    for (const [, target] of html.matchAll(/(?:src|href|data-full)="([^"#:]+)(?:#[a-z]+)?"/g)) {
      assert.ok(existsSync(join(out, target)), `${page} links to missing ${target}`);
    }
  }
  const landing = await readFile(join(out, 'index.html'), 'utf8');
  assert.match(landing, /Turn your content into an editable PowerPoint/);
  assert.match(landing, /href="workspace\.html#connect"/);
  const seen = new Set();
  async function walk(file) {
    if (seen.has(file)) return;
    seen.add(file);
    assert.ok(existsSync(file), `missing ${file}`);
    if (file.includes('vendor')) return;
    const code = await readFile(file, 'utf8');
    for (const [, from] of code.matchAll(/^\s*(?:import|export)\s[^'"]*?from\s+['"]([^'"]+)['"]/gm)) {
      assert.ok(from.startsWith('.'), `${file} imports "${from}"`);
      await walk(resolve(dirname(file), from));
    }
  }
  await walk(join(out, 'public/app.js'));
  assert.ok(seen.size > 12);
  for (const name of ['sample.md', 'favicon.png', 'style.css', 'vendor/pptxgen.bundle.js', '.nojekyll']) assert.ok(existsSync(join(out, name)), name);
});
