import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createClaudeKey } from '../src/claudekey.js';
import { generateSpec } from '../src/ai.js';
import { createServer } from '../src/server.js';
import { createStore } from '../src/store.js';

const KEY = 'sk-ant-test-0000000000000000abcd';
const reply = JSON.stringify({ title: 'T', slides: [{ type: 'bullets', title: 'A', bullets: ['b', 'c'] }] });

async function folder(t) {
  const dir = await mkdtemp(join(tmpdir(), 'vizz-claude-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}
const accepting = (seen) => (apiKey) => ({ models: { list: async () => { seen.push(apiKey); return { data: [] }; } } });
const rejecting = () => ({ models: { list: async () => { throw Object.assign(new Error('401'), { status: 401 }); } } });

test('a working key is checked, saved on this computer and never shown again', async (t) => {
  const file = join(await folder(t), 'claude.json');
  const seen = [];
  const claude = createClaudeKey({ file, anthropic: accepting(seen) });
  assert.deepEqual(await claude.status(), { connected: false, hint: '' });
  await claude.connect(`  ${KEY}  `);
  assert.deepEqual(seen, [KEY]);
  assert.deepEqual(await claude.status(), { connected: true, hint: '…abcd' });
  assert.equal(await claude.key(), KEY);
  await claude.disconnect();
  assert.equal((await claude.status()).connected, false);
  await assert.rejects(readFile(file, 'utf8'), { code: 'ENOENT' });
  await assert.rejects(claude.key(), /connect claude/i);
});

test('wrong or rejected keys are not saved', async (t) => {
  const file = join(await folder(t), 'claude.json');
  await assert.rejects(createClaudeKey({ file, anthropic: rejecting }).connect(KEY), /did not accept/i);
  await assert.rejects(createClaudeKey({ file, anthropic: rejecting }).connect('password123'), /sk-ant-/);
  await assert.rejects(createClaudeKey({ file, anthropic: rejecting }).connect('sk-ant-oat-example-not-a-real-token'), /subscription/i);
  await assert.rejects(readFile(file, 'utf8'), { code: 'ENOENT' });
});

test('a deck can be written with the connected key, alone or by the agent team', async () => {
  const used = [];
  const anthropic = (apiKey) => ({ beta: { messages: { stream: (body) => ({ finalMessage: async () => {
    used.push(apiKey);
    const text = body.messages[0].content.startsWith('You are the') ? '{}' : reply;
    return { stop_reason: 'end_turn', content: [{ type: 'text', text }] };
  } }) } } });
  const claude = { key: async () => KEY };
  assert.equal((await generateSpec({ connection: 'claude', brief: 'x', apiKey: 'ignored' }, { claude, anthropic })).title, 'T');
  assert.ok((await generateSpec({ connection: 'agents', engine: 'claude', content: '## A\n- b\n- c' }, { claude, anthropic })).slides.length);
  assert.ok(used.length > 1 && used.every((k) => k === KEY));
});

test('the web app connects and disconnects without ever returning the key', async (t) => {
  const claude = createClaudeKey({ file: join(await folder(t), 'claude.json'), anthropic: accepting([]) });
  const server = createServer({ store: createStore(await folder(t)), claude });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  const url = `http://127.0.0.1:${server.address().port}/api/claude`;
  const post = (body, headers = {}) => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
  assert.equal((await post({ action: 'connect', key: KEY }, { origin: 'https://evil.example' })).status, 403);
  const connected = await (await post({ action: 'connect', key: KEY })).text();
  assert.doesNotMatch(connected, /sk-ant/);
  assert.deepEqual(await (await fetch(url)).json(), { connected: true, hint: '…abcd' });
  assert.equal((await post({ action: 'disconnect' })).status, 200);
});
