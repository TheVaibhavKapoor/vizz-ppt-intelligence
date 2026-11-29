import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import JSZip from 'jszip';
import { validateSpec } from '../src/schema.js';
import { TEMPLATES } from '../src/templates.js';
import { compileDeck } from '../src/compile.js';
import { exportPptx } from '../src/export.js';
import { outlineFromText } from '../src/outline.js';

const long = 'Raising the discount from 10% to 25% cut margin by 3 to 4 points across every region that was reviewed in the study.';
const wide = [
  'Plan review',
  'Results',
  'Plan\tReturn\tGrowth\tWorst fall\tBefore (Return / Growth / Worst fall)\tLater period return',
  'North plan\t+41.5% (₹1,41,500)\t7.1%\t-12.6%\t+20.4% / 3.9% / -17.5%\t+0.5% a year',
  'South plan\t+22.4% (₹1,22,400)\t4.2%\t-13.2%\t-8.6% / -1.7% / -29.1%\t-1.8% a year',
  'Changes',
  'Item\tChange\tReturn',
  ...Array.from({ length: 9 }, (_, i) => `A${i}\tWeekly delivery slots, longer notice and a second dispatch shift instead of daily runs\t-${i}.8% (was -9.9%)`),
  '',
  'Meaning',
  ...Array.from({ length: 5 }, (_, i) => `Point ${i}: ${long}`),
  'History',
  ...Array.from({ length: 8 }, (_, i) => `- 202${i}: Exports started in two new markets with local partners`),
  'Growth flywheel',
  '- Better service for every dealer: faster replies and visits',
  '- More referrals', '- Higher volume', '- Lower unit cost', '- Better prices', '- More dealers',
  'Rollout plan',
  '1. Approve the capacity budget for the second shift', '2. Hire regional leads', '3. Start the pilot', '4. Review progress', '5. Scale up',
].join('\n');

const decks = async () => {
  const sample = await readFile(new URL('../examples/board-report.txt', import.meta.url), 'utf8');
  return [wide, sample].flatMap((text) => TEMPLATES.map((t) => compileDeck(validateSpec(outlineFromText(text)), t)));
};
const isFinePrint = (e) => e.y > 6.7 && e.h <= 0.35; // source line, footer, page number

/** Rough height in inches that the words need at their size. */
function needed(e) {
  const perLine = Math.max(1, Math.floor((e.w * 72 - 8) / (e.size * 0.5)));
  const lines = e.text.split('\n').reduce((n, l) => n + Math.max(1, Math.ceil(l.length / perLine)), 0);
  return (lines * e.size * 1.2) / 72;
}

test('no text or table is smaller than 14 points', async () => {
  for (const deck of await decks()) {
    for (const e of deck.slides.flatMap((s) => s.elements)) {
      if (e.type === 'text') assert.ok(e.size >= (isFinePrint(e) ? 12 : 14), `${e.size}pt: ${e.text}`);
      if (e.type === 'table') assert.ok(e.size >= 14, `table ${e.size}pt`);
    }
  }
});

test('text fits its box at that size', async () => {
  for (const deck of await decks()) {
    for (const e of deck.slides.flatMap((s) => s.elements).filter((x) => x.type === 'text')) {
      assert.ok(needed(e) <= e.h + 0.08, `${e.size}pt needs ${needed(e).toFixed(2)} of ${e.h.toFixed(2)}in (w ${e.w.toFixed(2)}): ${e.text}`);
    }
  }
});

test('crowded content is split over more slides without losing any', () => {
  const spec = validateSpec(outlineFromText(wide));
  const tables = spec.slides.filter((s) => s.type === 'table');
  assert.ok(tables.every((s) => s.rows[0].length <= 5 && s.rows.length <= 7));
  assert.ok(tables.flatMap((s) => s.rows[0]).includes('Later period return'));
  assert.equal(tables.filter((s) => s.title.startsWith('Changes')).flatMap((s) => s.rows.slice(1)).length, 9);
  const cards = spec.slides.filter((s) => s.type === 'cards' && s.title.startsWith('Meaning'));
  assert.equal(cards.flatMap((s) => s.items).length, 5);
  assert.ok(cards.every((s) => s.items.length <= 4));
});

test('a short line right above a list is a heading, even without a blank line', () => {
  const spec = validateSpec(outlineFromText('Plan\nNotes\nDemand is strong.\nRollout plan\n1. Hire\n2. Pilot'));
  assert.ok(spec.slides.some((s) => s.type === 'process' && s.title === 'Rollout plan'));
});

test('charts have large labels, values with units and a highlighted bar', async () => {
  const spec = validateSpec(outlineFromText('Sales\nRegion\tShare\nNorth\t42%\nSouth\t18%\nEast\t11%'));
  const deck = compileDeck(spec, TEMPLATES[0]);
  const chart = deck.slides.flatMap((s) => s.elements).find((e) => e.type === 'chart');
  assert.equal(chart.unit, '%');
  assert.equal(chart.highlight, 0);
  const zip = await JSZip.loadAsync(await exportPptx(deck));
  const xml = await zip.file(Object.keys(zip.files).find((n) => /ppt\/charts\/chart\d+\.xml$/.test(n))).async('string');
  const sizes = [...xml.matchAll(/ sz="(\d+)"/g)].map((m) => Number(m[1]));
  assert.ok(sizes.length && Math.min(...sizes) >= 1400, `smallest ${Math.min(...sizes)}`);
  assert.match(xml, /formatCode="General&quot;%&quot;"/);
});

test('a chart slide shows large summary figures beside the chart', () => {
  const spec = validateSpec(outlineFromText('Revenue\nQuarter\tRevenue\nQ1\t8\nQ2\t9.5\nQ3\t13.5'));
  const slide = compileDeck(spec, TEMPLATES[0]).slides[1];
  const big = slide.elements.filter((e) => e.type === 'text' && e.size >= 28).map((e) => e.text);
  assert.ok(big.includes('13.5') && big.includes('8'), big.join(' | '));
});
