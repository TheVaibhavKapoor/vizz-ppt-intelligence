import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import JSZip from 'jszip';
import { validateSpec, validateDeck } from '../src/schema.js';
import { outlineFromText } from '../src/outline.js';
import { composeSpec } from '../src/compose.js';
import { tableInsights, shiftInsights, seriesInsights } from '../src/insights.js';
import { compileDeck, PAGE } from '../src/compile.js';
import { composeTemplate, DECK_STYLES, DEFAULT_STYLE, DEFAULT_PALETTE } from '../src/styles.js';
import { exportPptx } from '../src/export.js';
import { buildDeck } from '../src/choose.js';
import { createStore } from '../src/store.js';
import { runAgents } from '../src/agents.js';

const content = [
  'Review', 'Plan results',
  'Plan\tReturn\tGrowth\tWorst fall\tBefore (Return / Growth / Worst fall)',
  'North\t+41%\t7%\t-12%\t+20% / 4% / -17%',
  'South\t+22%\t4%\t-13%\t-8% / -2% / -29%',
  'East\t+15%\t3%\t-9%\t+10% / 2% / -11%',
  'Yearly return',
  'Year\tNorth\tSouth', 'Y1\t+6%\t+2%', 'Y2\t+11%\t+3%', 'Y3\t+24%\t+13%', 'Y4\t-5%\t-4%',
  'Sales by region',
  'Region\tProducts\tServices\tSupport', 'North\t40\t20\t10', 'South\t25\t15\t5', 'East\t10\t10\t5',
].join('\n');
const base = () => validateSpec(outlineFromText(content));
const dense = () => validateSpec(composeSpec(base()));
const exhibits = (s) => s.slides.filter((x) => x.type === 'exhibit');
const kinds = (s) => new Set(exhibits(s).flatMap((x) => x.panels.map((p) => p.kind)));

test('figures from one topic are combined into dense exhibit pages with insights', () => {
  const before = base();
  const after = dense();
  assert.ok(after.slides.length < before.slides.length, `${after.slides.length} vs ${before.slides.length}`);
  const pages = exhibits(after);
  assert.ok(pages.length >= 3);
  assert.ok(pages.every((p) => p.panels.length >= 1 && p.panels.length <= 3 && p.insights.length <= 4));
  assert.ok(pages.filter((p) => p.insights.length >= 2).length >= 3);
  assert.ok(pages.filter((p) => p.panels.length >= 2).length >= 2);
});

test('the pages use several kinds of consulting chart', () => {
  const found = kinds(dense());
  for (const kind of ['stats', 'databars', 'dumbbell', 'chart', 'positioning', 'mekko']) assert.ok(found.has(kind), `${kind} in ${[...found]}`);
});

test('no figure from the source is lost when pages are combined', () => {
  const text = JSON.stringify(exhibits(dense()));
  for (const n of [41, 22, 15, 20, 29, 24, 13, 40, 25]) assert.match(text, new RegExp(`(?<![\\d.])${n}(?![\\d.])`), String(n));
});

test('insights are neutral, correct sums on the data', () => {
  const out = tableInsights([['Plan', 'Return', 'Worst fall'], ['A', '+41%', '-12%'], ['B', '+22%', '-13%'], ['C', '+15%', '-9%']]);
  assert.ok(out.includes('Return: highest A (41%), lowest C (15%), a gap of 26 points.'), out.join('\n'));
  assert.ok(out.some((t) => t === 'Worst fall: all 3 are below zero.'));
  assert.deepEqual(shiftInsights(['A', 'B'], [20, -8], [41, 22], '%').slice(0, 2), ['Both are higher than before.', 'Largest move: B, from -8% to 22% (+30 points).']);
});

test('exhibit pages stay on the page in every style, with nothing below 12 points', () => {
  for (const style of DECK_STYLES) {
    const deck = compileDeck(dense(), composeTemplate({ color: 'navy', deckStyle: style.id }));
    for (const slide of deck.slides) {
      assert.ok(slide.elements.length <= 400);
      for (const e of slide.elements) {
        assert.ok(e.x >= 0 && e.y >= 0 && e.w > 0 && e.h > 0 && e.x + e.w <= PAGE.w + 0.001 && e.y + e.h <= PAGE.h + 0.001, `${style.id} ${JSON.stringify(e)}`);
        if (e.type === 'text') assert.ok(e.size >= 12, `${e.size} ${e.text}`);
      }
    }
    assert.deepEqual(validateDeck(deck).slides, deck.slides);
  }
});

test('exhibit pages carry small native charts, shapes and icons', async () => {
  const deck = compileDeck(dense(), composeTemplate({ color: 'navy', deckStyle: 'storyline' }));
  const charts = deck.slides.flatMap((s) => s.elements).filter((e) => e.type === 'chart');
  assert.ok(charts.length && charts.every((c) => c.w <= 9 && c.small));
  assert.ok(deck.slides.flatMap((s) => s.elements).filter((e) => e.type === 'ellipse').length > 15);
  const zip = await JSZip.loadAsync(await exportPptx(deck));
  const xml = await zip.file(Object.keys(zip.files).find((n) => /ppt\/charts\/chart\d+\.xml$/.test(n))).async('string');
  assert.ok(Math.max(...[...xml.matchAll(/ sz="(\d+)"/g)].map((m) => Number(m[1]))) <= 1300);
  const xmls = await Promise.all(Object.keys(zip.files).filter((n) => /ppt\/charts\/chart\d+\.xml$/.test(n)).map((n) => zip.file(n).async('string')));
  assert.ok(xmls.some((source) => source.includes('<c:barChart>') && source.includes('<c:min val="0"/>')));
});

test('decks built by the app use exhibit pages by default', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'vizz-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const store = createStore(dir);
  for (const choice of [{}, { deckStyle: 'storyline', color: 'navy' }]) {
    const deck = await buildDeck(store, outlineFromText(content), choice);
    assert.ok(deck.slides.some((s) => s.elements.some((e) => e.type === 'text' && e.text === 'What it means')), JSON.stringify(choice));
    if (!choice.deckStyle) {
      assert.equal(deck.templateId, DEFAULT_STYLE + '--' + DEFAULT_PALETTE);
      assert.equal(deck.slides[0].background, '#512636');
      assert.ok(deck.slides.some((s) => s.elements.some((e) => e.type === 'text' && e.text === 'PLAN RESULTS')));
    }
  }
});

test('the advisory layout keeps source credits and currency precision across exhibits', async () => {
  const spec = outlineFromText([
    '# Service review', '## Regional cost', '',
    '| Region | Cost per order | On time |', '| --- | --- | --- |',
    '| East | $4.90 | 92% |', '| North | $4.30 | 94% |', '| West | $4.10 | 95% |',
    'Source: Illustrative operations data',
  ].join('\n'));
  const deck = await buildDeck({}, spec);
  const contentSlides = deck.slides.slice(1, -1);
  assert.ok(contentSlides.length >= 2);
  assert.ok(contentSlides.every((s) => s.elements.some((e) => e.text === 'Source: Illustrative operations data')));
  assert.ok(contentSlides.some((s) => s.elements.some((e) => e.text === '$4.90')));
});

test('an analyst agent adds grounded insights and invented ones are dropped', async () => {
  const ask = async (prompt) => {
    const role = prompt.match(/^You are the ([a-z ]+) agent/)[1];
    if (role === 'analyst') return JSON.stringify({ insights: ['North is ahead on return at 41%.', 'Margins reached 93%.'] });
    return role === 'critic' ? '{"approved": true}' : '{}';
  };
  const { spec, report } = await runAgents({ content }, ask);
  const text = JSON.stringify(spec);
  assert.match(text, /North is ahead on return at 41%/);
  assert.doesNotMatch(text, /93%/);
  assert.ok(report.some((r) => r.agent === 'fact check'));
});

test('table figures are never cut short', () => {
  const rows = [['Plan', 'Return', 'Growth', 'Worst fall', 'Before (all)', 'Later period return'], ['North plan', '+41.5%', '7.1%', '-12.6%', '+20% / 4% / -17%', '+0.5%'], ['South plan', '+22.4%', '4.2%', '-13.2%', '-8% / -2% / -29%', '-1.8%']];
  const spec = validateSpec({ title: 't', slides: [{ type: 'exhibit', title: 't', insights: [], panels: [{ kind: 'databars', title: 'Detail', rows }] }] });
  const texts = compileDeck(spec, composeTemplate({})).slides[0].elements.filter((e) => e.type === 'text').map((e) => e.text);
  for (const value of ['41.5%', '-12.6%', '-1.8%']) assert.ok(texts.includes(value), `${value} in ${texts.join(' | ')}`);
});

test('pages have no filler insights and no repeated facts', () => {
  const notes = validateSpec(composeSpec(validateSpec(outlineFromText('Changes\nItem\tChange\tReturn\nA\tLonger\t+1% (was -2%)\nB\tWider\t-3% (was -6%)\nC\tSame\tnot changed'))));
  const page = notes.slides.find((s) => s.type === 'exhibit');
  assert.deepEqual(page.insights, ['Return: 2 of 2 with an earlier figure are higher than before.']);
  const wings = validateSpec(composeSpec(validateSpec(outlineFromText('Wings\nWidth\tGrowth\n100\t23%\n200\t6%'))));
  const facts = wings.slides.flatMap((s) => s.insights ?? []);
  assert.equal(facts.filter((t) => /highest 100/.test(t)).length, 1, facts.join(' | '));
  assert.deepEqual(seriesInsights('R', ['a', 'b', 'c'], [1, 2, -1]).at(-1), 'R: 1 of 3 is below zero.');
});

test('a page without insights uses the full width, and long insights are not cut', () => {
  const long = 'Orders rose in both regions (North from 120 to 180, South from 90 to 140), mostly during the weeks when the new warehouse opened.';
  const make = (insights) => compileDeck(validateSpec({ title: 't', slides: [{ type: 'exhibit', title: 't', insights, panels: [{ kind: 'grid', title: 'g', rows: [['a', 'b'], ['c', 'd']] }] }] }), composeTemplate({})).slides[0].elements;
  assert.ok(make([]).find((e) => e.type === 'table').w > 12);
  assert.ok(make([long, 'Short one.', 'Another short one.', 'A fourth.']).some((e) => e.text === long));
});

test('a wide table always gets the full width of the exhibit area', () => {
  const rows = [['a', 'b', 'c', 'd', 'e'], ['North plan', '1%', '2%', '3%', '4%'], ['South plan', '5%', '6%', '7%', '8%']];
  const dumb = { kind: 'dumbbell', title: 'd', labels: ['x'], before: [1], after: [2] };
  const slide = { type: 'exhibit', title: 't', insights: ['One.'], panels: [dumb, dumb, { kind: 'databars', title: 'Detail', rows }] };
  const elements = compileDeck(validateSpec({ title: 't', slides: [slide] }), composeTemplate({})).slides[0].elements;
  assert.ok(elements.some((e) => e.type === 'rect' && Math.abs(e.h - 0.02) < 0.001 && e.w > 8));
  assert.ok(elements.some((e) => e.type === 'text' && e.text === 'North plan'));
});