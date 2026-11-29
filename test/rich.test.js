import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import { validateSpec, validateDeck } from '../src/schema.js';
import { TEMPLATES } from '../src/templates.js';
import { compileDeck, PAGE } from '../src/compile.js';
import { exportPptx } from '../src/export.js';
import { outlineFromText, parseCell } from '../src/outline.js';
import { ICONS, pickIcon } from '../public/icons.js';

const tabbed = [
  'Both plans were set up in the first half and reviewed in the second.',
  'Results (full period)',
  'Plan\tReturn\tGrowth\tWorst fall\tBefore (Return / Growth / Worst fall)',
  'North\t+41.5% (₹1,41,500)\t7.1%\t-12.6%\t+20.4% / 3.9% / -17.5%',
  'South\t+22.4% (₹1,22,400)\t4.2%\t-13.2%\t-8.6% / -1.7% / -29.1%',
  'Year-wise return',
  'Year\tNorth\tSouth',
  'Y1\t+6.2%\t+2.8%',
  'Y2\t+11.4%\t+3.3%',
  'Y3\t+24.9%\t+13.5%',
  'Y4\t-5.1%\t-4.4%',
  'What changed',
  'Item\tChange\tReturn a year',
  'A1\tHold five instead of three\t+2.1% (was -1.1%)',
  'A2\tWider stop\t-3.1% (was -5.4%)',
  'B1\tLonger hold\t-9.2% (was -9.9%)',
  '',
  'What this means',
  'Most of the jump (North from 3.9% to 7.1%, South from -1.7% to 4.2%) comes from the first half.',
  'A slower rollout held up in new regions, which suggests the fast version was rushed.',
].join('\n');

const spec = () => validateSpec(outlineFromText(tabbed));
const charts = (s) => s.slides.filter((x) => x.type === 'chart' || x.type === 'dashboard');

test('cells with notes, money and "was" values are read', () => {
  assert.deepEqual(parseCell('+41.5% (₹1,41,500)'), { value: 41.5, prefix: '', suffix: '%', was: null });
  assert.deepEqual(parseCell('+2.1% (was -1.1%)'), { value: 2.1, prefix: '', suffix: '%', was: -1.1 });
  assert.equal(parseCell('about 1%').value, 1);
  assert.equal(parseCell('+0.5% a year').value, 0.5);
  assert.equal(parseCell('+20.4% / 3.9% / -17.5%'), null);
  assert.equal(parseCell('Hold five instead of three'), null);
  assert.equal(parseCell('2.5-day plan'), null);
});

test('tab-separated tables become charts, never text boxes of raw rows', () => {
  const s = spec();
  assert.ok(charts(s).length >= 4, s.slides.map((x) => `${x.type}:${x.title}`).join(' | '));
  assert.doesNotMatch(JSON.stringify(s), /\\t/);
  assert.equal(s.title, 'Results (full period)');
});

test('a small comparison table becomes a scorecard with metric tiles', () => {
  const card = spec().slides.find((x) => x.type === 'dashboard' && x.title.startsWith('Results'));
  assert.equal(card.metrics.length, 4);
  assert.deepEqual(card.series.map((x) => x.name), ['North', 'South']);
  assert.match(card.takeaway, /North leads.*41\.5%.*22\.4%/);
});

test('earlier values in a table are charted as before against after', () => {
  const shifts = charts(spec()).filter((x) => x.series.map((y) => y.name).join() === 'Before,After');
  assert.ok(shifts.some((x) => x.categories.includes('North') && x.series[0].values.includes(20.4)));
  assert.ok(shifts.some((x) => x.categories.includes('A1') && x.series[0].values.includes(-1.1)));
});

test('"from X to Y" in sentences becomes a before and after chart', () => {
  const found = charts(spec()).find((x) => x.title.startsWith('What this means') && x.categories.join() === 'North,South');
  assert.deepEqual(found.series.map((x) => x.values), [[3.9, -1.7], [7.1, 4.2]]);
});

test('detail tables are color coded by gain and loss', () => {
  const deck = compileDeck(spec(), TEMPLATES[0]);
  const table = deck.slides.flatMap((x) => x.elements).find((e) => e.type === 'table' && e.fills);
  const colors = new Set(table.fills.flat().filter(Boolean));
  assert.equal(colors.size, 2);
  assert.deepEqual(validateDeck(deck).slides, deck.slides);
});

test('every icon stays inside its box', () => {
  assert.ok(Object.keys(ICONS).length >= 16);
  for (const [name, shapes] of Object.entries(ICONS)) {
    for (const [x, y] of shapes.flat()) assert.ok(x >= 0 && x <= 24 && y >= 0 && y <= 24, name);
  }
  assert.equal(pickIcon('Quarterly revenue'), 'money');
  assert.equal(pickIcon('Hiring the team'), 'people');
  assert.ok(ICONS[pickIcon('zzz', 3)]);
});

test('every content slide carries icons and exports them as vector shapes', async () => {
  const deck = compileDeck(spec(), TEMPLATES[0]);
  for (const slide of deck.slides) {
    assert.ok(slide.elements.some((e) => e.type === 'icon'), JSON.stringify(slide.elements.find((e) => e.type === 'text')));
    for (const e of slide.elements) assert.ok(e.x >= 0 && e.y >= 0 && e.x + e.w <= PAGE.w + 0.001 && e.y + e.h <= PAGE.h + 0.001);
  }
  const zip = await JSZip.loadAsync(await exportPptx(deck));
  assert.match(await zip.file('ppt/slides/slide1.xml').async('string'), /<a:custGeom>/);
});

test('long sentences are shown whole, without a chopped-off heading', () => {
  assert.doesNotMatch(JSON.stringify(spec()), /…/);
});

test('a change between percentages is never reported as a percent of a percent', () => {
  const s = validateSpec(outlineFromText('Returns\nYear\tPlan\n2021\t+6.2%\n2022\t+9%\n2023\t-5.1%'));
  const takeaway = charts(s)[0].takeaway;
  assert.equal(takeaway, 'Plan went from 6.2% in 2021 to -5.1% in 2023');
});

test('a before and after headline names the figures', () => {
  const found = charts(spec()).find((x) => x.title.endsWith('Return before and after'));
  assert.equal(found.takeaway, 'North: 20.4% to 41.5%; South: -8.6% to 22.4%');
});

test('one sentence about a table becomes its headline instead of a repeat slide', () => {
  const s = validateSpec(outlineFromText('Wings and growth\nWider stops cut growth sharply.\nWings\tGrowth\n100\t23%\n200\t6%'));
  const body = s.slides.filter((x) => !['title', 'closing'].includes(x.type));
  assert.equal(body.length, 1);
  assert.equal(body[0].takeaway, 'Wider stops cut growth sharply.');
});

test('a "Label: ..." paragraph stays together on one card', () => {
  const s = validateSpec(outlineFromText('Meaning\nReal gains: Plan B improved. The slower version held up.\nWeak gains: Plan A barely moved.'));
  const cards = s.slides.find((x) => x.type === 'cards');
  assert.deepEqual(cards.items[0], { title: 'Real gains', detail: 'Plan B improved. The slower version held up.' });
  assert.equal(cards.items.length, 2);
});
