import test from 'node:test';
import assert from 'node:assert/strict';
import { validateSpec, validateDeck } from '../src/schema.js';
import { TEMPLATES, validateTemplate } from '../src/templates.js';
import { compileDeck, fitSize, PAGE } from '../src/compile.js';
import { outlineFromText } from '../src/outline.js';

const sample = {
  title: 'Plan',
  slides: [
    { type: 'title', title: 'Plan', subtitle: 'FY27' },
    { type: 'section', title: 'Context' },
    { type: 'bullets', title: 'Why', bullets: ['a', 'b'] },
    { type: 'columns', title: 'Options', columns: [{ heading: 'A', bullets: ['x'] }, { heading: 'B', bullets: ['y'] }] },
    { type: 'kpi', title: 'Numbers', metrics: [{ value: '42%', label: 'Share' }] },
    { type: 'chart', title: 'Growth', chartType: 'bar', categories: ['Q1', 'Q2'], series: [{ name: 'Rev', values: [1, 2] }] },
    { type: 'table', title: 'Grid', rows: [['h1', 'h2'], ['1', '2']] },
    { type: 'process', title: 'Steps', steps: [{ title: 'One', detail: 'd' }, { title: 'Two' }] },
    { type: 'matrix', title: '2x2', xAxis: 'Effort', yAxis: 'Value', quadrants: [{ heading: 'q1' }, { heading: 'q2' }, { heading: 'q3' }, { heading: 'q4' }] },
    { type: 'closing', title: 'Thanks' },
  ],
};

test('every slide type compiles to elements inside the page', () => {
  for (const template of TEMPLATES) {
    const deck = compileDeck(validateSpec(sample), template);
    assert.equal(deck.slides.length, sample.slides.length);
    for (const slide of deck.slides) {
      assert.ok(slide.elements.length > 0);
      for (const el of slide.elements) {
        assert.ok(el.x >= 0 && el.y >= 0, `negative position ${JSON.stringify(el)}`);
        assert.ok(el.x + el.w <= PAGE.w + 0.001 && el.y + el.h <= PAGE.h + 0.001, `off page ${template.id} ${JSON.stringify(el)}`);
      }
    }
    assert.deepEqual(validateDeck(deck).slides, deck.slides);
  }
});

test('invalid specs are rejected with a readable message', () => {
  assert.throws(() => validateSpec({ title: 'x', slides: [] }), /at least one slide/);
  assert.throws(() => validateSpec({ title: 'x', slides: [{ type: 'nope' }] }), /slide 1.*type/i);
  assert.throws(() => validateSpec({ title: 'x', slides: [{ type: 'chart', title: 't', categories: ['a'], series: [{ name: 's', values: ['z'] }] }] }), /slide 1.*number/i);
});

test('long bullet lists continue on extra slides without losing items', () => {
  const bullets = Array.from({ length: 14 }, (_, i) => `item ${i}`);
  const spec = validateSpec({ title: 'x', slides: [{ type: 'bullets', title: 'Long', bullets }] });
  assert.equal(spec.slides.length, 3);
  assert.deepEqual(spec.slides.flatMap((s) => s.bullets), bullets);
});

test('fitSize shrinks long text and keeps short text at the maximum', () => {
  assert.equal(fitSize('Short', 10, 1, 32, 12), 32);
  assert.ok(fitSize('word '.repeat(80), 5, 1, 32, 12) < 20);
});

test('deck validation strips unsafe values', () => {
  const deck = compileDeck(validateSpec(sample), TEMPLATES[0]);
  deck.slides[0].elements = [
    { type: 'image', x: 1, y: 1, w: 1, h: 1, data: 'https://evil.example/a.png' },
    { type: 'rect', x: 99, y: -4, w: 50, h: 1, fill: 'red;}' },
    { type: 'script', x: 0, y: 0, w: 1, h: 1 },
  ];
  const els = validateDeck(deck).slides[0].elements;
  assert.equal(els.length, 1);
  assert.match(els[0].fill, /^#[0-9A-F]{6}$/);
  assert.ok(els[0].x + els[0].w <= PAGE.w && els[0].y >= 0);
});

test('custom brand template keeps valid colors and rejects bad ones', () => {
  const t = validateTemplate({ name: 'Acme', colors: { primary: '#ff0000' }, headingFont: 'Georgia', footer: 'Acme' });
  assert.equal(t.colors.primary, '#FF0000');
  assert.ok(t.colors.text);
  assert.ok(t.id.startsWith('custom-'));
  assert.throws(() => validateTemplate({ name: 'x', colors: { primary: 'blue' } }), /primary/);
  assert.throws(() => validateTemplate({ colors: {} }), /name/);
});

test('built-in templates use no consulting firm names', () => {
  assert.ok(TEMPLATES.length >= 4);
  assert.doesNotMatch(JSON.stringify(TEMPLATES), /mckinsey|bcg|boston consulting|accenture|bain/i);
});

test('markdown notes become a draft deck without AI', () => {
  const spec = validateSpec(outlineFromText('# My Plan\nintro line\n## Goals\n- grow\n- save\n## Data\n| a | b |\n|---|---|\n| 1 | 2 |\n'));
  assert.equal(spec.title, 'My Plan');
  assert.deepEqual(spec.slides.map((s) => s.type), ['title', 'cards', 'table', 'closing']);
  assert.deepEqual(spec.slides[1].items.map((i) => i.title), ['grow', 'save']);
});

test('csv figures become a chart and csv text stays a table', () => {
  const chart = outlineFromText('q,rev\nQ1,"1,200"\nQ2,1500', { filename: 'sales.csv' }).slides.find((s) => s.type === 'chart');
  assert.deepEqual(chart.series[0].values, [1200, 1500]);
  const table = outlineFromText('name,city\nA,"Pune, MH"\nB,Delhi', { filename: 'sites.csv' }).slides.find((s) => s.type === 'table');
  assert.deepEqual(table.rows[1], ['A', 'Pune, MH']);
});

test('plain text with no headings still produces slides', () => {
  const spec = validateSpec(outlineFromText('We should expand. Costs are rising. Act now.'));
  assert.ok(spec.slides.some((s) => s.type === 'cards'));
});
