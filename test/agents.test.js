import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import JSZip from 'jszip';
import { runAgents } from '../src/agents.js';
import { generateImage } from '../src/images.js';
import { generateSpec } from '../src/ai.js';
import { validateSpec } from '../src/schema.js';
import { TEMPLATES } from '../src/templates.js';
import { compileDeck } from '../src/compile.js';
import { exportPptx } from '../src/export.js';
import { outlineFromText } from '../src/outline.js';
import { createStore } from '../src/store.js';
import { createMcpHandler } from '../src/mcp.js';

const content = 'Plan\nSales\nQuarter\tSales\nQ1\t8\nQ2\t13\nOutlook\n- Demand is strong\n- Hiring is slow';
const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

/** A stand-in model: answers according to which agent is asking. */
function fake(overrides = {}) {
  const calls = [];
  const replies = {
    strategist: () => ({ title: 'Sales are climbing', subtitle: 'Board review' }),
    designer: () => ({ type: 'process', title: 'Outlook', steps: [{ title: 'Demand is strong' }, { title: 'Hiring is slow' }] }),
    copywriter: () => ({ title: 'Momentum is real', takeaway: 'Sales rose while hiring lags', notes: 'Talk track' }),
    critic: () => ({ approved: true }),
    'art director': () => ({ prompt: 'abstract blue shapes' }),
    ...overrides,
  };
  const ask = async (prompt) => {
    const role = prompt.match(/^You are the ([a-z ]+) agent/)[1];
    calls.push({ role, prompt });
    return JSON.stringify(replies[role](prompt, calls));
  };
  return { ask, calls };
}

test('every content slide is worked on by designer, copywriter and critic agents', async () => {
  const { ask, calls } = fake();
  const { spec, report } = await runAgents({ content }, ask);
  const roles = new Set(calls.map((c) => c.role));
  for (const role of ['strategist', 'designer', 'copywriter', 'critic']) assert.ok(roles.has(role), role);
  assert.equal(spec.title, 'Sales are climbing');
  assert.ok(spec.slides.some((s) => s.type === 'process' && s.title === 'Momentum is real' && s.notes === 'Talk track'));
  assert.ok(report.length > 0);
});

test('agents may reword a chart but never change its figures', async () => {
  const { ask, calls } = fake({ designer: () => ({ type: 'chart', title: 'x', categories: ['Q1'], series: [{ name: 's', values: [999] }] }) });
  const { spec } = await runAgents({ content }, ask);
  const chart = spec.slides.find((s) => s.type === 'chart');
  assert.deepEqual(chart.series[0].values, [8, 13]);
  assert.ok(calls.filter((c) => c.role === 'designer').every((c) => !c.prompt.includes('"chart"') || !c.prompt.includes('current slide: {"type":"chart"')));
});

test('wording with an invented figure is rejected', async () => {
  const { ask } = fake({ copywriter: () => ({ title: 'Sales rose 900%', takeaway: 'Margin hit 77%' }) });
  const { spec, report } = await runAgents({ content }, ask);
  assert.doesNotMatch(JSON.stringify(spec), /900|77/);
  assert.ok(report.some((r) => /figure/.test(r.note)));
});

test('the critic can send wording back once', async () => {
  let reviews = 0;
  const { ask, calls } = fake({ critic: () => (reviews++ === 0 ? { approved: false, problem: 'Title is vague' } : { approved: true }) });
  await runAgents({ content }, ask);
  assert.ok(calls.some((c) => c.role === 'copywriter' && c.prompt.includes('Title is vague')));
});

test('a broken agent answer keeps the designed slide, a dead connection is reported', async () => {
  const { spec } = await runAgents({ content }, async () => 'garbage');
  assert.deepEqual(spec.slides.map((s) => s.type), validateSpec(outlineFromText(content)).slides.map((s) => s.type));
  await assert.rejects(runAgents({ content }, async () => { throw new Error('refused'); }), /could not reach/i);
});

test('the image agent adds cover art that exports into PowerPoint', async () => {
  const { ask } = fake();
  const asked = [];
  const { spec } = await runAgents({ content }, ask, { makeImage: async (p) => { asked.push(p); return `data:image/png;base64,${png}`; } });
  assert.equal(asked.length, 1);
  assert.match(asked[0], /abstract blue shapes/);
  assert.match(asked[0], /no text/i);
  const deck = compileDeck(validateSpec(spec), TEMPLATES[0]);
  assert.ok(deck.slides[0].elements.some((e) => e.type === 'image'));
  const zip = await JSZip.loadAsync(await exportPptx(deck));
  assert.ok(Object.keys(zip.files).some((n) => /ppt\/media\/.*\.png$/.test(n)));
});

test('a failed image does not lose the deck', async () => {
  const { ask } = fake();
  const { spec, report } = await runAgents({ content }, ask, { makeImage: async () => { throw new Error('quota'); } });
  assert.equal(spec.slides[0].image, undefined);
  assert.ok(report.some((r) => r.agent === 'image' && /quota/.test(r.note)));
});

test('image requests go to the chosen server and keep the saved key private', async () => {
  const seen = [];
  const fetch = async (url, init) => { seen.push({ url, headers: init.headers, body: JSON.parse(init.body) }); return { ok: true, json: async () => ({ data: [{ b64_json: png }] }) }; };
  const out = await generateImage({ prompt: 'p', model: 'img', baseUrl: 'http://localhost:9000/v1' }, fetch, { OPENAI_API_KEY: 'secret' });
  assert.match(out, /^data:image\/png;base64,/);
  assert.equal(seen[0].url, 'http://localhost:9000/v1/images/generations');
  assert.equal(seen[0].headers.authorization, undefined);
  await assert.rejects(generateImage({ prompt: 'p', baseUrl: '' }, fetch, {}), /image model/i);
});

test('the agent team runs through the chosen AI connection', async () => {
  const { ask } = fake();
  const fetch = async (url, init) => ({ ok: true, json: async () => ({ message: { content: await ask(JSON.parse(init.body).messages[0].content) } }) });
  const out = await generateSpec({ connection: 'agents', engine: 'local', model: 'tiny', content }, { fetch });
  assert.equal(out.title, 'Sales are climbing');
});

test('running a Claude plan from the app is off unless the owner enables it', async () => {
  await assert.rejects(generateSpec({ connection: 'cli', provider: 'claude', brief: 'x', acknowledged: true }, { env: {}, runCli: async () => '' }), /VIZZ_ENABLE_CLAUDE_CLI/);
});

test('a connected AI can hand over raw content to be designed', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'vizz-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const handle = createMcpHandler(createStore(dir));
  const init = await handle({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} });
  assert.equal(init.result.serverInfo.name, 'vizz');
  const made = await handle({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'design_from_content', arguments: { content } } });
  assert.ok(JSON.parse(made.result.content[0].text).slides >= 3);
});

test('line charts with several series are not cluttered with labels', async () => {
  const spec = validateSpec({ title: 'l', slides: [{ type: 'chart', title: 'l', chartType: 'line', categories: ['a', 'b'], series: [{ name: 'x', values: [1, 2] }, { name: 'y', values: [2, 1] }] }] });
  const zip = await JSZip.loadAsync(await exportPptx(compileDeck(spec, TEMPLATES[0])));
  const xml = await zip.file(Object.keys(zip.files).find((n) => /ppt\/charts\/chart\d+\.xml$/.test(n))).async('string');
  assert.doesNotMatch(xml, /<c:showVal val="1"\/>/);
});

test('a split table never leaves a single row or column behind', () => {
  const table = (cols, rows) => validateSpec({ title: 't', slides: [{ type: 'table', title: 't', rows: Array.from({ length: rows }, () => Array.from({ length: cols }, () => 'a long enough cell value that needs room to wrap')) }] });
  for (const s of table(6, 6).slides) assert.ok(s.rows.length >= 3 && s.rows[0].length >= 3);
});

test('doughnut shares are labelled as whole percentages, not fractions', async () => {
  const spec = validateSpec({ title: 'd', slides: [{ type: 'chart', title: 'd', chartType: 'doughnut', unit: '%', categories: ['a', 'b'], series: [{ name: 's', values: [55, 45] }] }] });
  const zip = await JSZip.loadAsync(await exportPptx(compileDeck(spec, TEMPLATES[0])));
  const xml = await zip.file(Object.keys(zip.files).find((n) => /ppt\/charts\/chart\d+\.xml$/.test(n))).async('string');
  assert.match(xml, /formatCode="0%"/);
  assert.doesNotMatch(xml, /<c:dLbls>(?:(?!<\/c:dLbls>)[\s\S])*General&quot;%&quot;/);
});