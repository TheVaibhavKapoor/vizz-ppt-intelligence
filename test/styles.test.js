import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PALETTES, DECK_STYLES, composeTemplate, applyStyle } from '../src/styles.js';
import { validateSpec } from '../src/schema.js';
import { compileDeck, PAGE } from '../src/compile.js';
import { TEMPLATES } from '../src/templates.js';
import { outlineFromText } from '../src/outline.js';
import { connectStatus, connect } from '../src/connect.js';
import { createServer } from '../src/server.js';
import { createStore } from '../src/store.js';

const content = [
  'Review', 'Revenue', 'Quarter\tRevenue', 'Q1\t8', 'Q2\t9.5', 'Q3\t13.5',
  'Priorities', '- Capacity: add a shift', '- Talent: hire leads', '- Systems: move off spreadsheets',
  'Regions', 'Region\tOffices\tCity', 'North\t2\tPune', 'West\t3\tSurat',
  'Risks', '- Single plant', '- Manual planning',
  'Next steps', '1. Approve budget', '2. Hire', '3. Pilot',
].join('\n');
const base = () => validateSpec(outlineFromText(content));
const styled = (id) => validateSpec(applyStyle(base(), id));
const deckOf = (id, color = 'navy') => compileDeck(styled(id), composeTemplate({ color, deckStyle: id }));
const texts = (slide) => slide.elements.filter((e) => e.type === 'text').map((e) => e.text);

test('colors and presentation styles are separate choices', () => {
  assert.ok(PALETTES.length >= 6 && DECK_STYLES.length >= 8);
  assert.ok(DECK_STYLES.filter((s) => s.group === 'Strategy').length >= 5);
  const a = composeTemplate({ color: 'green', deckStyle: 'storyline' });
  const b = composeTemplate({ color: 'green', deckStyle: 'marketing' });
  assert.deepEqual(a.colors, b.colors);
  assert.notDeepEqual(a.look, b.look);
  const own = composeTemplate({ color: { primary: '#8A1538', accent: '#D4A017' }, deckStyle: 'storyline' });
  assert.equal(own.colors.primary, '#8A1538');
  assert.throws(() => composeTemplate({ color: 'nope' }), /color/i);
  assert.throws(() => composeTemplate({ color: 'navy', deckStyle: 'nope' }), /style/i);
});

test('a brand template keeps its logo and footer under any style', () => {
  const t = composeTemplate({ brand: { ...TEMPLATES[0], id: 'custom-a', footer: 'Acme', logo: 'data:image/png;base64,AAAA' }, deckStyle: 'datafirst' });
  assert.equal(t.footer, 'Acme');
  assert.equal(t.logo, 'data:image/png;base64,AAAA');
});

test('no style is named after a company', () => {
  assert.doesNotMatch(JSON.stringify([DECK_STYLES, PALETTES]), /mckinsey|bcg|boston|bain|deloitte|accenture/i);
});

test('every style lays out every slide on the page without inventing figures', () => {
  const known = new Set(content.match(/\d+(?:\.\d+)?/g));
  for (const style of DECK_STYLES) {
    for (const slide of deckOf(style.id).slides) {
      for (const e of slide.elements) {
        assert.ok(e.x >= 0 && e.y >= 0 && e.x + e.w <= PAGE.w + 0.001 && e.y + e.h <= PAGE.h + 0.001, `${style.id} ${JSON.stringify(e)}`);
        if (e.type === 'chart') for (const v of e.series.flatMap((s) => s.values)) assert.ok(known.has(String(v)), `${style.id} ${v}`);
        if (e.type === 'text') assert.ok(e.size >= 12);
      }
    }
  }
});

test('storyline style puts the conclusion in the title and the topic above it', () => {
  const chart = styled('storyline').slides.find((s) => s.type === 'chart');
  assert.equal(chart.title, 'Revenue rose 69% from Q1 to Q3');
  assert.equal(chart.kicker, 'Revenue');
  assert.ok(!chart.takeaway);
  const slide = deckOf('storyline').slides.find((s) => texts(s).includes('REVENUE'));
  assert.ok(texts(slide).includes('Revenue rose 69% from Q1 to Q3'));
});

test('data-first style greys everything except the point and moves tables to an appendix', () => {
  const spec = styled('datafirst');
  const appendix = spec.slides.findIndex((s) => s.type === 'section' && s.title === 'Appendix');
  assert.ok(appendix > 0);
  assert.ok(spec.slides.slice(0, appendix).every((s) => s.type !== 'table'));
  const chart = deckOf('datafirst').slides.flatMap((s) => s.elements).find((e) => e.type === 'chart' && e.highlight !== undefined);
  assert.match(chart.colors[0], /^#([0-9A-F]{2})\1\1$/);
});

test('roadmap style adds contents, section dividers and a findings table', () => {
  const spec = styled('roadmap');
  assert.equal(spec.slides.find((s) => s.title === 'Summary of findings').type, 'table');
  assert.ok(spec.slides.filter((s) => s.type === 'section').length >= 4);
});

test('transformation style numbers its section dividers', () => {
  const dividers = styled('transformation').slides.filter((s) => s.type === 'section');
  assert.deepEqual(dividers.slice(0, 2).map((s) => s.number), [1, 2]);
  const big = deckOf('transformation').slides.flatMap((s) => s.elements).find((e) => e.text === '01' && e.size >= 80);
  assert.ok(big);
});

test('sales pitch style drops the agenda', () => {
  assert.ok(base().slides.some((s) => s.type === 'agenda'));
  assert.ok(!styled('pitch').slides.some((s) => s.type === 'agenda'));
});

test('connecting a plan registers Vizz with the official tool, never handling sign-in', async () => {
  const ran = [];
  const run = async (command, args) => { ran.push([command, ...args]); return args.includes('get') ? 'vizz: connected' : 'added'; };
  const find = () => '/bin/tool';
  await connect('claude', { run, find });
  assert.equal(ran[0][0], 'claude');
  assert.deepEqual(ran[0].slice(1, 7), ['mcp', 'add', '--scope', 'user', 'vizz', '--']);
  assert.match(ran[0].at(-1), /mcp\.js$/);
  assert.doesNotMatch(JSON.stringify(ran), /login|token|oauth/i);
  const status = await connectStatus({ run, find });
  assert.deepEqual(status.claude, { installed: true, connected: true });
  await assert.rejects(connect('other', { run, find }), /unknown/i);
  await assert.rejects(connect('claude', { run, find: () => null }), /not installed/i);
});

test('the web app creates a deck from a color and a style', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'vizz-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const server = createServer({ store: createStore(dir) });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  const url = `http://127.0.0.1:${server.address().port}/api`;
  const post = (path, body) => fetch(`${url}/${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const options = await (await fetch(`${url}/styles`)).json();
  assert.ok(options.palettes.length && options.styles.length);
  const made = await post('decks', { text: content, color: 'crimson', deckStyle: 'storyline' });
  const deck = await made.json();
  assert.equal(made.status, 200);
  assert.ok(deck.slides.some((s) => s.elements.some((e) => e.text === 'REVENUE')));
  assert.equal((await post('decks', { text: content, color: 'nope' })).status, 400);
  const preview = await (await post('preview', { color: 'teal', deckStyle: 'transformation' })).json();
  assert.ok(preview.slides.length >= 2);
});
