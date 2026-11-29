import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { playbook, ROLES } from '../src/playbooks.js';
import { DECK_STYLES } from '../src/styles.js';
import { runAgents } from '../src/agents.js';
import { createStore } from '../src/store.js';
import { createMcpHandler } from '../src/mcp.js';

const content = 'Plan\nSales\nQuarter\tSales\nQ1\t8\nQ2\t13\nOutlook\n- Demand is strong\n- Hiring is slow';

async function prompts(deckStyle) {
  const seen = [];
  await runAgents({ content, deckStyle }, async (prompt) => {
    seen.push(prompt);
    const role = prompt.match(/^You are the ([a-z ]+) agent/)[1];
    if (role === 'copywriter') return '{"title": "Demand is strong"}';
    return role === 'critic' ? '{"approved": true}' : '{}';
  });
  return seen;
}

test('every style has guidance for every agent', () => {
  for (const style of DECK_STYLES) {
    for (const role of ROLES) assert.ok(playbook(style.id, role).length > 100, `${style.id} ${role}`);
  }
  assert.ok(playbook('unknown', 'critic').length > 100);
});

test('styles give agents different guidance', () => {
  assert.notEqual(playbook('datafirst', 'designer'), playbook('roadmap', 'designer'));
  assert.match(playbook('datafirst', 'designer'), /grey/i);
  assert.match(playbook('roadmap', 'designer'), /option|roadmap/i);
});

test('each agent receives the playbook for the chosen style', async () => {
  const seen = await prompts('roadmap');
  for (const role of ['strategist', 'designer', 'copywriter', 'analyst', 'critic']) {
    const prompt = seen.find((p) => p.startsWith(`You are the ${role} agent`));
    assert.ok(prompt?.includes(playbook('roadmap', role)), role);
  }
});

test('a connected AI gets the same guidance with the slide format', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'vizz-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const handle = createMcpHandler(createStore(dir));
  const reply = await handle({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'slide_format', arguments: { deckStyle: 'datafirst' } } });
  assert.ok(reply.result.content[0].text.includes(playbook('datafirst', 'designer')));
});
