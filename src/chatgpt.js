// "Sign in with ChatGPT" for an open-source app running on the user's own computer, following
// OpenAI's published flow: https://developers.openai.com/siwc/token-sharing-open-source
// The user signs in on OpenAI's own page; this app receives tokens limited to plan usage.
import http from 'node:http';
import { spawn } from 'node:child_process';
import { createHash, createPublicKey, createVerify, randomBytes, randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { httpError } from './errors.js';

const AUTH = 'https://auth.openai.com';
const AUTHORIZE = `${AUTH}/api/accounts/authorize`;
const TOKEN = `${AUTH}/api/accounts/oauth/token`;
const API = 'https://api.openai.com/v1';
const SCOPE = 'openid profile email offline_access resource.invoke chatgpt.tokens.use.direct';
const PLAN_SCOPE = 'chatgpt.tokens.use.direct';
const SIGN_IN_TIMEOUT = 10 * 60 * 1000;

const MESSAGES = {
  subscription_sharing_user_not_eligible: 'Your ChatGPT account is not eligible to use its plan in this app.',
  subscription_sharing_usage_limit_exceeded: 'You have reached a ChatGPT usage limit. Check ChatGPT settings, under Usage.',
  subscription_sharing_usage_unavailable: 'ChatGPT plan usage is temporarily unavailable. Try again shortly.',
};

/** Opens the system browser without passing the address through a shell. */
function openInBrowser(url) {
  const [command, args] = process.platform === 'win32' ? ['rundll32', ['url.dll,FileProtocolHandler', url]]
    : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
  const child = spawn(command, args, { stdio: 'ignore', detached: true });
  child.on('error', () => {});
  child.unref();
}

const page = (title, text) => `<!doctype html><meta charset="utf-8"><title>${title}</title><body style="font:16px system-ui;margin:48px;color:#232228"><h1 style="color:#512636">${title}</h1><p>${text}</p>`;

export function createChatGPT({ file = join(homedir(), '.config', 'vizz', 'chatgpt.json'), fetch: fetchImpl = fetch, openBrowser = openInBrowser, now = Date.now } = {}) {
  let pending = null;
  let error = '';
  let refreshing = null;
  let models = null;

  const load = async () => {
    try {
      return JSON.parse(await readFile(file, 'utf8'));
    } catch {
      return {};
    }
  };
  async function save(record) {
    await mkdir(dirname(file), { recursive: true, mode: 0o700 });
    const temp = `${file}.${randomBytes(4).toString('hex')}.tmp`;
    await writeFile(temp, JSON.stringify(record), { mode: 0o600 });
    await rename(temp, file);
  }

  const postForm = async (url, fields) => {
    const res = await fetchImpl(url, { method: 'POST', redirect: 'error', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(fields) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(httpError(502, `ChatGPT sign-in failed (${data.error ?? res.status})`), { code: data.error });
    return data;
  };

  /** Checks the signature and claims of the identity token before trusting it. */
  async function verifyIdentity(token, clientId, nonce) {
    const fail = () => httpError(401, 'The ChatGPT sign-in could not be verified');
    const [head, body, signature] = String(token).split('.');
    if (!signature) throw fail();
    const header = JSON.parse(Buffer.from(head, 'base64url'));
    const claims = JSON.parse(Buffer.from(body, 'base64url'));
    const { keys = [] } = await (await fetchImpl(`${AUTH}/.well-known/jwks.json`)).json();
    const key = keys.find((k) => k.kid === header.kid);
    if (header.alg !== 'RS256' || !key) throw fail();
    const valid = createVerify('RSA-SHA256').update(`${head}.${body}`).verify(createPublicKey({ key, format: 'jwk' }), Buffer.from(signature, 'base64url'));
    const seconds = now() / 1000;
    const audience = [claims.aud].flat();
    if (!valid || claims.iss !== AUTH || !audience.includes(clientId) || claims.exp < seconds - 60 || claims.iat > seconds + 300 || claims.nonce !== nonce) throw fail();
    return claims;
  }

  const tokenFields = (data) => ({
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_at: now() + Number(data.expires_in ?? 3600) * 1000,
  });

  async function finish(query, attempt) {
    if (query.get('error')) throw httpError(401, query.get('error') === 'access_denied' ? 'Sign-in was declined' : 'ChatGPT sign-in failed');
    const issued = query.get('client_id') ?? attempt.clientId;
    if (!issued || issued === 'dynamic_agent_client') throw httpError(502, 'ChatGPT did not finish registering this app');
    if (attempt.clientId && issued !== attempt.clientId) throw httpError(401, 'The ChatGPT sign-in could not be verified');
    const data = await postForm(TOKEN, { grant_type: 'authorization_code', client_id: issued, code: query.get('code') ?? '', code_verifier: attempt.verifier, redirect_uri: attempt.redirect, resource: API });
    const claims = await verifyIdentity(data.id_token, issued, attempt.nonce);
    if (!String(data.scope).split(' ').includes(PLAN_SCOPE)) throw httpError(403, "ChatGPT plan use isn't enabled. Sign in again and allow it.");
    const record = await load();
    await save({ host_id: record.host_id, client_id: issued, subject: claims.sub, email: claims.email ?? '', id_token: data.id_token, ...tokenFields(data) });
    models = null;
  }

  function stop() {
    if (!pending) return;
    clearTimeout(pending.timer);
    pending.server.close();
    pending = null;
  }

  async function signIn() {
    stop();
    error = '';
    const record = await load();
    if (!record.host_id) await save({ ...record, host_id: `urn:uuid:${randomUUID()}` });
    const stored = await load();
    const attempt = { state: randomBytes(24).toString('base64url'), nonce: randomBytes(24).toString('base64url'), verifier: randomBytes(48).toString('base64url'), clientId: stored.client_id };

    const server = http.createServer(async (req, res) => {
      const url = new URL(req.url, 'http://127.0.0.1');
      const reply = (status, title, text) => { res.writeHead(status, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', connection: 'close' }); res.end(page(title, text)); };
      if (url.pathname !== '/auth/callback') return reply(404, 'Not found', '');
      // A reply that does not match this attempt is ignored.
      if (url.searchParams.get('state') !== attempt.state) return reply(400, 'Sign-in not accepted', 'This reply did not match the sign-in that Vizz started.');
      try {
        await finish(url.searchParams, attempt);
        reply(200, 'Connected to ChatGPT', 'You can close this tab and return to Vizz.');
      } catch (e) {
        error = e.message;
        reply(200, 'Not connected', 'Return to Vizz to see why and to try again.');
      }
      stop();
    });
    await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
    attempt.redirect = `http://127.0.0.1:${server.address().port}/auth/callback`;
    const timer = setTimeout(() => { error = 'Sign-in timed out'; stop(); }, SIGN_IN_TIMEOUT);
    timer.unref?.();
    pending = { server, timer };

    const url = new URL(AUTHORIZE);
    url.search = new URLSearchParams({
      client_id: stored.client_id ?? 'dynamic_agent_client',
      ...(stored.client_id ? (stored.id_token ? { id_token_hint: stored.id_token } : {}) : { agent_name_hint: 'Vizz PPT Intelligence' }),
      ext_agent_host_id: stored.host_id,
      response_type: 'code',
      redirect_uri: attempt.redirect,
      scope: SCOPE,
      resource: API,
      state: attempt.state,
      nonce: attempt.nonce,
      code_challenge: createHash('sha256').update(attempt.verifier).digest('base64url'),
      code_challenge_method: 'S256',
    });
    openBrowser(url.href);
    return { url: url.href };
  }

  async function status() {
    const record = await load();
    return { connected: !!record.refresh_token, pending: !!pending, email: record.refresh_token ? record.email : '', error };
  }

  async function accessToken() {
    const record = await load();
    if (!record.refresh_token) throw httpError(401, 'Sign in with ChatGPT first (Connectors).');
    if (record.expires_at - now() > 60_000) return record.access_token;
    // Refresh tokens change on every use, so only one refresh may run at a time.
    refreshing ??= (async () => {
      try {
        const data = await postForm(TOKEN, { grant_type: 'refresh_token', client_id: record.client_id, refresh_token: record.refresh_token, resource: API });
        await save({ ...record, ...tokenFields(data) });
        return data.access_token;
      } catch (e) {
        if (/invalid_grant|invalid_refresh_token|token_expired|refresh_token/.test(e.code ?? '')) {
          await save({ host_id: record.host_id, client_id: record.client_id });
          throw httpError(401, 'Your ChatGPT sign-in has ended. Sign in again.');
        }
        throw e;
      } finally {
        refreshing = null;
      }
    })();
    return refreshing;
  }

  async function signOut() {
    stop();
    const record = await load();
    if (record.refresh_token) {
      try {
        const { revocation_endpoint: revoke } = await (await fetchImpl(`${AUTH}/.well-known/openid-configuration`)).json();
        if (revoke?.startsWith(`${AUTH}/`)) {
          await fetchImpl(revoke, { method: 'POST', redirect: 'error', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ token: record.refresh_token, token_type_hint: 'refresh_token', client_id: record.client_id }) });
        }
      } catch {
        error = 'Signed out here. To remove access fully, also check your ChatGPT settings.';
      }
    }
    await save({ host_id: record.host_id, client_id: record.client_id });
    models = null;
  }

  /** The models the signed-in plan lists. */
  async function listModels() {
    if (models) return models;
    const res = await fetchImpl(`${API}/models`, { headers: { authorization: `Bearer ${await accessToken()}` } });
    if (!res.ok) throw httpError(502, `ChatGPT did not return a model list (${res.status})`);
    const data = await res.json();
    models = (data.models ?? data.data ?? []).filter((m) => m.visibility === 'list').map((m) => ({ id: m.slug ?? m.id, name: m.display_name ?? m.slug ?? m.id }));
    return models;
  }

  async function ask(prompt, model) {
    const chosen = model || (await listModels())[0]?.id;
    if (!chosen) throw httpError(502, 'Your ChatGPT plan lists no model for this app');
    const res = await fetchImpl(`${API}/responses`, {
      method: 'POST',
      redirect: 'error',
      headers: { authorization: `Bearer ${await accessToken()}`, 'content-type': 'application/json' },
      // Plan usage requires store:false and stream:true.
      body: JSON.stringify({ model: chosen, store: false, stream: true, input: [{ type: 'message', role: 'user', content: [{ type: 'input_text', text: prompt }] }] }),
      signal: AbortSignal.timeout(10 * 60 * 1000),
    });
    const explain = (code, fallback) => httpError(502, MESSAGES[code] ?? `ChatGPT could not answer (${code ?? fallback})`);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw explain(data.error?.code, data.detail ?? res.status);
    }
    const decoder = new TextDecoder();
    let buffer = '';
    let text = '';
    for await (const chunk of res.body) {
      buffer += decoder.decode(chunk, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop();
      for (const line of lines) {
        if (!line.startsWith('data:')) continue;
        let event;
        try { event = JSON.parse(line.slice(5)); } catch { continue; }
        if (event.type === 'response.output_text.delta') text += event.delta;
        if (event.type === 'response.completed') return text;
        if (event.type === 'response.failed' || event.type === 'error') throw explain(event.response?.error?.code ?? event.code, 'failed');
        if (event.type === 'response.incomplete') throw httpError(502, 'ChatGPT stopped before finishing. Ask for fewer slides.');
      }
    }
    throw httpError(502, 'The answer from ChatGPT ended early');
  }

  return { signIn, signOut, status, accessToken, models: listModels, ask };
}
