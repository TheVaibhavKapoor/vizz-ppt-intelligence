import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import { validateSpec, validateDeck } from '../src/schema.js';
import { TEMPLATES } from '../src/templates.js';
import { compileDeck, PAGE } from '../src/compile.js';
import { exportPptx } from '../src/export.js';
import { outlineFromText, parseNumber } from '../src/outline.js';
import { upgradeSpec } from '../src/upgrade.js';
import { localStatus, localSpec, grounded } from '../src/local.js';
import { generateSpec } from '../src/ai.js';

const items = (n) => Array.from({ length: n }, (_, i) => ({ title: `Item ${i + 1}`, detail: 'Some supporting detail for this item' }));
const chartData = { categories: ['A', 'B', 'C'], series: [{ name: 'S', values: [3, 5, 2] }, { name: 'T', values: [1, 2, 3] }] };
const visuals = [
  { type: 'agenda', title: 'Agenda', items: ['One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight'] },
  { type: 'cards', title: 'Cards', items: items(6), takeaway: 'The point of the slide' },
  { type: 'timeline', title: 'Timeline', events: Array.from({ length: 8 }, (_, i) => ({ label: `202${i}`, detail: 'Something happened' })) },
  { type: 'funnel', title: 'Funnel', stages: [{ label: 'Leads', value: '1000' }, { label: 'Trials', value: '300' }, { label: 'Buyers', value: '50' }] },
  { type: 'pyramid', title: 'Pyramid', levels: items(5) },
  { type: 'cycle', title: 'Cycle', steps: items(6) },
  { type: 'rings', title: 'Rings', metrics: [{ value: 72, label: 'A' }, { value: 40, label: 'B' }, { value: 5, label: 'C' }, { value: 100, label: 'D' }] },
  { type: 'waterfall', title: 'Bridge', items: [{ label: 'Start', value: 100 }, { label: 'Up', value: 30 }, { label: 'Down', value: -50 }, { label: 'Loss', value: -120 }] },
  { type: 'dashboard', title: 'Dashboard', metrics: [{ value: '42%', label: 'Share' }, { value: '9', label: 'Sites' }], chartType: 'stacked', ...chartData },
  ...['bar', 'hbar', 'stacked', 'line', 'area', 'pie', 'doughnut'].map((chartType) => ({ type: 'chart', title: chartType, chartType, ...chartData })),
];
const types = (spec) => spec.slides.map((s) => s.type);
const find = (spec, type) => spec.slides.find((s) => s.type === type);
const draft = (text) => validateSpec(outlineFromText(text));

test('every infographic stays on the page in every template', () => {
  const spec = validateSpec({ title: 'v', slides: visuals });
  for (const template of TEMPLATES) {
    const deck = compileDeck(spec, template);
    for (const slide of deck.slides) {
      for (const e of slide.elements) {
        assert.ok(e.x >= 0 && e.y >= 0 && e.x + e.w <= PAGE.w + 0.001 && e.y + e.h <= PAGE.h + 0.001, `${template.id} ${JSON.stringify(e)}`);
      }
    }
    assert.deepEqual(validateDeck(deck).slides, deck.slides);
  }
});

test('infographics export as native PowerPoint shapes and charts', async () => {
  const zip = await JSZip.loadAsync(await exportPptx(compileDeck(validateSpec({ title: 'v', slides: visuals }), TEMPLATES[0])));
  const all = async (re) => (await Promise.all(Object.keys(zip.files).filter((n) => re.test(n)).map((n) => zip.file(n).async('string')))).join('');
  const slides = await all(/ppt\/slides\/slide\d+\.xml$/);
  assert.match(slides, /prst="chevron"|prst="roundRect"/);
  const charts = await all(/ppt\/charts\/chart\d+\.xml$/);
  for (const tag of ['c:doughnutChart', 'c:areaChart', 'c:lineChart', 'c:pieChart']) assert.ok(charts.includes(tag), tag);
  assert.match(charts, /<c:grouping val="stacked"\/>/);
  assert.match(charts, /<c:barDir val="bar"\/>/);
});

test('numbers with money, commas and Indian units are read', () => {
  assert.deepEqual(parseNumber('$4.2M'), { value: 4.2, prefix: '$', suffix: 'M' });
  assert.deepEqual(parseNumber('1,200'), { value: 1200, prefix: '', suffix: '' });
  assert.deepEqual(parseNumber('₹ 12 Cr'), { value: 12, prefix: '₹', suffix: 'Cr' });
  assert.deepEqual(parseNumber('-3.5%'), { value: -3.5, prefix: '', suffix: '%' });
  assert.equal(parseNumber('about ten'), null);
});

test('a numeric table becomes a chart with a headline worked out from the data', () => {
  const spec = draft('# R\n## Revenue\n| Quarter | Revenue |\n|---|---|\n| Q1 | 12 |\n| Q2 | 15 |\n| Q3 | 19 |\n| Q4 | 24 |');
  const chart = find(spec, 'chart');
  assert.deepEqual(chart.categories, ['Q1', 'Q2', 'Q3', 'Q4']);
  assert.deepEqual(chart.series[0].values, [12, 15, 19, 24]);
  assert.match(chart.takeaway, /100%.*Q1.*Q4/);
});

test('shares of a whole become a doughnut and separate percentages become rings', () => {
  assert.equal(find(draft('## Mix\n- North: 50%\n- South: 30%\n- West: 20%'), 'chart').chartType, 'doughnut');
  const rings = find(draft('## Scores\n- Quality: 91%\n- On time: 78%\n- Retention: 85%'), 'rings');
  assert.deepEqual(rings.metrics.map((m) => m.value), [91, 78, 85]);
});

test('dated points become a timeline and steps become a process', () => {
  assert.ok(find(draft('## History\n- 2021: Founded\n- 2023: First plant\n- 2025: Exports begin'), 'timeline'));
  const process = find(draft('## Rollout plan\n1. Hire the team\n2. Run a pilot\n3. Scale up'), 'process');
  assert.deepEqual(process.steps.map((s) => s.title), ['Hire the team', 'Run a pilot', 'Scale up']);
});

test('funnel, bridge, cycle, pyramid and SWOT content get matching graphics', () => {
  assert.ok(find(draft('## Sales funnel\n- Leads: 1000\n- Trials: 300\n- Buyers: 50'), 'funnel'));
  assert.ok(find(draft('## Profit bridge\n- Last year: 100\n- Price: +20\n- Cost: -15'), 'waterfall'));
  assert.ok(find(draft('## Growth flywheel\n- Attract\n- Convert\n- Retain'), 'cycle'));
  assert.ok(find(draft('## Priority pyramid\n- Vision\n- Strategy\n- Tasks'), 'pyramid'));
  const swot = find(draft('## Strengths\n- Brand\n## Weaknesses\n- Cost\n## Opportunities\n- Exports\n## Threats\n- Rivals'), 'matrix');
  assert.deepEqual(swot.quadrants.map((q) => q.heading), ['Strengths', 'Weaknesses', 'Opportunities', 'Threats']);
});

test('plain prose with figures becomes metric cards, never a wall of bullets', () => {
  const spec = draft('Performance\nRevenue grew 18% to $4.2M this year. Customer count reached 1,200. Churn fell to 3%. The team opened two offices.\n\nOutlook\nDemand stays strong. Hiring is the main constraint. We will add a second shift.');
  assert.ok(find(spec, 'kpi') || find(spec, 'dashboard'));
  assert.ok(find(spec, 'cards'));
  assert.ok(!types(spec).includes('bullets'));
});

test('long decks get an executive summary and agenda, and end with a closing slide', () => {
  const text = ['A', 'B', 'C', 'D'].map((s) => `## Topic ${s}\n- first point ${s}\n- second point ${s}`).join('\n');
  const spec = draft(`# Board review\n${text}`);
  assert.deepEqual(types(spec).slice(0, 3), ['title', 'cards', 'agenda']);
  assert.equal(spec.slides[1].title, 'Executive summary');
  assert.equal(types(spec).at(-1), 'closing');
});

test('the engine never introduces a number that is not in the content or computed from it', () => {
  const spec = draft('## Notes\nWe should expand into new regions. Partners are keen.');
  assert.doesNotMatch(JSON.stringify(spec.slides.map(({ type, ...s }) => s)), /\d/);
});

test('very large content still fits the slide limit', () => {
  const text = Array.from({ length: 90 }, (_, i) => `## Part ${i}\n- point one\n- point two`).join('\n');
  assert.ok(draft(text).slides.length <= 60);
});

test('bullet slides from an AI are upgraded to cards', () => {
  const spec = upgradeSpec(validateSpec({ title: 'x', slides: [{ type: 'bullets', title: 'T', bullets: ['Cost: falls fast', 'Speed improves'], notes: 'n' }] }));
  assert.equal(spec.slides[0].type, 'cards');
  assert.deepEqual(spec.slides[0].items[0], { title: 'Cost', detail: 'Falls fast' });
  assert.equal(spec.slides[0].notes, 'n');
});

test('invented figures are detected', () => {
  assert.ok(grounded({ metrics: [{ value: '1,200' }] }, 'we have 1200 users'));
  assert.ok(!grounded({ metrics: [{ value: '85%' }] }, 'we have 1200 users'));
});

test('local model status reports when nothing is running', async () => {
  assert.deepEqual(await localStatus(async () => { throw new Error('refused'); }), { running: false, models: [] });
  const ok = await localStatus(async () => ({ ok: true, json: async () => ({ models: [{ name: 'tiny' }] }) }));
  assert.deepEqual(ok, { running: true, models: ['tiny'] });
});

test('local model slides are used when honest and replaced by the engine when they invent figures', async () => {
  const answers = [
    { type: 'cards', title: 'Hiring limits growth', items: [{ title: 'Demand', detail: 'Strong' }, { title: 'Hiring', detail: 'Slow' }] },
    { type: 'kpi', title: 'Made up', metrics: [{ value: '99%', label: 'invented' }] },
  ];
  const fetch = async (url, init) => {
    assert.equal(url, 'http://localhost:11434/api/chat');
    assert.equal(JSON.parse(init.body).format, 'json');
    return { ok: true, json: async () => ({ message: { content: JSON.stringify(answers.shift()) } }) };
  };
  const spec = await localSpec({ content: '## Outlook\nDemand is strong but hiring is slow.\n## Next\n- Hire\n- Train', model: 'tiny' }, fetch);
  assert.ok(spec.slides.some((s) => s.title === 'Hiring limits growth'));
  assert.ok(!spec.slides.some((s) => s.title === 'Made up'));
});

test('the local connection explains how to start when no model is available', async () => {
  const fetch = async () => { throw new Error('refused'); };
  await assert.rejects(generateSpec({ connection: 'local', model: 'tiny', content: '## A\n- b\n- c' }, { fetch }), /not running/i);
});

test('a long numeric table is still shown when it is too big to chart', () => {
  const rows = Array.from({ length: 30 }, (_, i) => `| R${i} | ${i} |`).join('\n');
  const spec = draft(`## Big\n| Name | Count |\n|---|---|\n${rows}`);
  const tables = spec.slides.filter((s) => s.type === 'table');
  assert.equal(tables.flatMap((s) => s.rows.slice(1)).length, 30);
});

test('an unreadable local model answer keeps the designed slide', async () => {
  const fetch = async () => ({ ok: true, json: async () => ({ message: { content: 'not json' } }) });
  const spec = await localSpec({ content: '## Next\n- Hire\n- Train', model: 'tiny' }, fetch);
  assert.ok(spec.slides.some((s) => s.title === 'Next'));
});

test('chart labels keep decimals and a single series uses one color', async () => {
  const spec = validateSpec({ title: 'c', slides: [{ type: 'chart', title: 'c', categories: ['Q1', 'Q2'], series: [{ name: 'Revenue', values: [9.5, 13.5] }] }] });
  const zip = await JSZip.loadAsync(await exportPptx(compileDeck(spec, TEMPLATES[0])));
  const xml = await zip.file(Object.keys(zip.files).find((n) => /ppt\/charts\/chart\d+\.xml$/.test(n))).async('string');
  assert.match(xml, /<c:numFmt formatCode="General"/);
  const barColors = new Set([...xml.matchAll(/<c:dPt>[\s\S]*?<a:srgbClr val="(\w+)"/g)].map((m) => m[1]));
  assert.ok(barColors.size <= 2);
});

test('one leftover sentence becomes a banner, not a slide of its own', () => {
  const spec = draft('Performance\nRevenue grew 18% this year. Customer count reached 1,200. The team opened two new offices.');
  assert.equal(find(spec, 'kpi').takeaway, 'The team opened two new offices.');
  assert.equal(find(spec, 'cards'), undefined);
});
