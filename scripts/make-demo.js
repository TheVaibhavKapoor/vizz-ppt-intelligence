#!/usr/bin/env node
// Builds the sample PowerPoint from examples/advisory-brief.md and lists its slides, so the
// pictures in docs/screenshots can be exported from the same file.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createStore } from '../src/store.js';
import { buildDeck } from '../src/choose.js';
import { outlineFromText } from '../src/outline.js';
import { exportPptx } from '../src/export.js';

const at = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));
const style = process.argv[2] || 'advisory';
const color = process.argv[3];
const out = process.argv[4] || at('docs/demos/vizz-sample-deck.pptx');
const text = await readFile(at('examples/advisory-brief.md'), 'utf8');
const deck = await buildDeck(createStore(at('data')), outlineFromText(text), { deckStyle: style, ...(color ? { color } : {}) });
await mkdir(at('docs/demos'), { recursive: true });
await writeFile(out, await exportPptx(deck));
deck.slides.forEach((s, i) => {
  const words = s.elements.filter((e) => e.type === 'text').map((e) => e.text).join(' | ');
  const marks = [...new Set(s.elements.map((e) => e.type))].join(',');
  console.log(`${i + 1}\t${marks}\t${words.slice(0, 140)}`);
});
