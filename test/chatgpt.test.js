import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { generateKeyPairSync, createSign, createHash } from 'node:crypto';
import { createChatGPT } from '../src/chatgpt.js';
import { generateSpec } from '../src/ai.js';
import { createServer } from '../src/server.js';
import { createStore } from '../src/store.js';

const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'k1', alg: 'RS256', use: 'sig' };
const b64 = (v) => Buffer.from(JSON.stringify(v)).toString('base64url');
function idToken(claims) {
  const body = `${b64({ alg: 'RS256', kid: 'k1' })}.${b64(claims)}`;
  return `${body}.${createSign('RSA-SHA256').update(body).sign(privateKey).toString('base64url')}`;
}
const PLAN = 'openid profile email offline_access resource.invoke chatgpt.tokens.use.direct';
const json = (value, status = 200) => ({ ok: status < 400, status, json: async () => value, text: async () => JSON.stringify(value) });
const sse = (events) => ({ ok: true, status: 200, body: (async function* stream() { for (const e of events) yield Buffer.from(`data: ${JSON.stringify(e)}\n\n`); }()) });

async function setup(t, { scope = PLAN, claims = {}, responses = [] } = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'vizz-auth-'));
  const calls = [];
  let now = 1_800_000_000_000;
  let nonce = '';
  const opened = [];
  const fetch = async (url, init = {}) => {
    const form = init.body instanceof URLSearchParams ? Object.fromEntries(init.body) : null;
    calls.push({ url: String(url), form, init });
    if (String(url).endsWith('/jwks.json')) return json({ keys: [jwk] });
    if (String(url).endsWith('/openid-configuration')) return json({ revocation_endpoint: 'https://auth.openai.com/revoke' });
    if (String(url).endsWith('/oauth/token')) {
      return json({
        access_token: `access-${calls.length}`, refresh_token: `refresh-${calls.length}`, token_type: 'Bearer', expires_in: 3600, scope,
        id_token: idToken({ iss: 'https://auth.openai.com', aud: 'oaiapp_1', sub: 'user', email: 'a@example.com', nonce, iat: now / 1000, exp: now / 1000 + 3600, ...claims }),
      });
    }
    if (String(url).endsWith('/v1/models')) return json({ models: [{ slug: 'm-hidden', visibility: 'hide' }, { slug: 'm-one', display_name: 'One', visibility: 'list' }] });
    if (String(url).endsWith('/revoke')) return json({});
    return responses.shift();
  };
  const chatgpt = createChatGPT({ file: join(dir, 'chatgpt.json'), fetch, openBrowser: (url) => opened.push(new URL(url)), now: () => now });
  t.after(async () => {
    await chatgpt.signOut();
    await rm(dir, { recursive: true, force: true });
  });
  /** Plays the part of the browser returning from OpenAI. */
  async function approve(extra = {}) {
    const { url } = await chatgpt.signIn();
    const asked = new URL(url);
    nonce = asked.searchParams.get('nonce');
    const back = new URL(asked.searchParams.get('redirect_uri'));
    back.search = new URLSearchParams({ code: 'abc', state: asked.searchParams.get('state'), client_id: 'oaiapp_1', ...extra });
    const page = await globalThis.fetch(back);
    return { asked, status: page.status };
  }
  return { chatgpt, calls, opened, approve, file: join(dir, 'chatgpt.json'), later: (s) => { now += s * 1000; } };
}

test('sign-in opens the official page with a protected request', async (t) => {
  const { approve, opened, chatgpt, calls } = await setup(t);
  const { asked, status } = await approve();
  assert.equal(status, 200);
  assert.equal(opened[0].origin + opened[0].pathname, 'https://auth.openai.com/api/accounts/authorize');
  const q = asked.searchParams;
  assert.equal(q.get('client_id'), 'dynamic_agent_client');
  assert.equal(q.get('code_challenge_method'), 'S256');
  assert.match(q.get('ext_agent_host_id'), /^urn:uuid:/);
  assert.match(q.get('redirect_uri'), /^http:\/\/127\.0\.0\.1:\d+\/auth\/callback$/);
  assert.equal(q.get('resource'), 'https://api.openai.com/v1');
  assert.match(q.get('scope'), /chatgpt\.tokens\.use\.direct/);
  const exchange = calls.find((c) => c.form?.grant_type === 'authorization_code').form;
  assert.equal(exchange.client_id, 'oaiapp_1');
  assert.equal(createHash('sha256').update(exchange.code_verifier).digest('base64url'), q.get('code_challenge'));
  assert.deepEqual(await chatgpt.status(), { connected: true, pending: false, email: 'a@example.com', error: '' });
});

test('a forged state, bad token or missing plan permission is refused', async (t) => {
  const forged = await setup(t);
  assert.equal((await forged.approve({ state: 'wrong' })).status, 400);
  assert.equal((await forged.chatgpt.status()).connected, false);
  const other = await setup(t, { claims: { aud: 'someone-else' } });
  await other.approve();
  assert.match((await other.chatgpt.status()).error, /could not be verified/);
  const noPlan = await setup(t, { scope: 'openid email' });
  await noPlan.approve();
  assert.match((await noPlan.chatgpt.status()).error, /plan use isn't enabled/);
});

test('declining leaves the app signed out', async (t) => {
  const { chatgpt, approve, calls } = await setup(t);
  await approve({ error: 'access_denied' });
  assert.equal((await chatgpt.status()).connected, false);
  assert.ok(!calls.some((c) => c.url.endsWith('/oauth/token')));
});

test('an expiring token is refreshed once, and sign-out revokes it', async (t) => {
  const { chatgpt, approve, calls, later, file } = await setup(t);
  await approve();
  later(3590);
  const [a, b] = await Promise.all([chatgpt.accessToken(), chatgpt.accessToken()]);
  assert.equal(a, b);
  assert.equal(calls.filter((c) => c.form?.grant_type === 'refresh_token').length, 1);
  await chatgpt.signOut();
  assert.equal(calls.at(-1).url, 'https://auth.openai.com/revoke');
  assert.doesNotMatch(await readFile(file, 'utf8'), /refresh-|access-/);
});

test('questions use the plan models and the streaming Responses API', async (t) => {
  const done = sse([{ type: 'response.output_text.delta', delta: 'Hel' }, { type: 'response.output_text.delta', delta: 'lo' }, { type: 'response.completed' }]);
  const limit = sse([{ type: 'response.failed', response: { error: { code: 'subscription_sharing_usage_limit_exceeded' } } }]);
  const { chatgpt, approve, calls } = await setup(t, { responses: [done, limit] });
  await approve();
  assert.deepEqual(await chatgpt.models(), [{ id: 'm-one', name: 'One' }]);
  assert.equal(await chatgpt.ask('Hi'), 'Hello');
  const call = calls.find((c) => c.url.endsWith('/v1/responses'));
  const body = JSON.parse(call.init.body);
  assert.deepEqual([body.model, body.store, body.stream], ['m-one', false, true]);
  assert.match(call.init.headers.authorization, /^Bearer access-/);
  await assert.rejects(chatgpt.ask('Hi'), /usage limit/i);
});

test('a deck can be written with the ChatGPT plan, alone or by the agent team', async () => {
  const reply = JSON.stringify({ title: 'T', slides: [{ type: 'bullets', title: 'A', bullets: ['b', 'c'] }] });
  const chatgpt = { ask: async (prompt) => (prompt.startsWith('You are the') ? '{}' : reply) };
  assert.equal((await generateSpec({ connection: 'chatgpt', brief: 'x' }, { chatgpt })).title, 'T');
  const team = await generateSpec({ connection: 'agents', engine: 'chatgpt', content: '## A\n- b\n- c' }, { chatgpt });
  assert.ok(team.slides.length);
});

test('the web app exposes sign-in status and actions without exposing tokens', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'vizz-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  let signed = 0;
  const chatgpt = { status: async () => ({ connected: false }), models: async () => [], signIn: async () => { signed++; return { url: 'https://auth.openai.com/x' }; }, signOut: async () => {} };
  const server = createServer({ store: createStore(dir), chatgpt });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}/api/chatgpt`;
  assert.deepEqual(await (await fetch(base)).json(), { connected: false, models: [] });
  const post = (headers) => fetch(base, { method: 'POST', headers, body: '{"action":"signin"}' });
  assert.equal((await post({ 'content-type': 'application/json', origin: 'https://evil.example' })).status, 403);
  assert.equal((await (await post({ 'content-type': 'application/json' })).json()).url, 'https://auth.openai.com/x');
  assert.equal(signed, 1);
});
