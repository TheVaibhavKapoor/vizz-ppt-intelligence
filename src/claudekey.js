// Connects Claude with the user's own API key, which Anthropic supports for other apps.
// A Claude subscription sign-in is deliberately not offered: Anthropic does not permit it.
// Subscribers use Vizz from inside Claude Code instead (see connect.js).
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import Anthropic from '@anthropic-ai/sdk';
import { httpError } from './errors.js';

export function createClaudeKey({
  file = join(homedir(), '.config', 'vizz', 'claude.json'),
  anthropic = (apiKey) => new Anthropic({ apiKey }),
} = {}) {
  const load = async () => {
    try {
      return JSON.parse(await readFile(file, 'utf8')).key ?? '';
    } catch {
      return '';
    }
  };

  return {
    async status() {
      const key = await load();
      return { connected: !!key, hint: key ? `…${key.slice(-4)}` : '' };
    },
    async connect(input) {
      const key = String(input ?? '').trim();
      if (key.startsWith('sk-ant-oat')) throw httpError(400, 'That is a subscription sign-in token. Anthropic does not permit it here; use an API key.');
      if (!/^sk-ant-[A-Za-z0-9_-]{16,}$/.test(key)) throw httpError(400, 'A Claude API key starts with sk-ant-. Create one in the Claude Console.');
      try {
        // Listing models proves the key works without spending credits.
        await anthropic(key).models.list({ limit: 1 });
      } catch (e) {
        throw httpError(401, e.status === 401 || e.status === 403 ? 'Claude did not accept that key' : `Claude could not be reached: ${e.message}`);
      }
      await mkdir(dirname(file), { recursive: true, mode: 0o700 });
      await writeFile(file, JSON.stringify({ key }), { mode: 0o600 });
      return this.status();
    },
    async disconnect() {
      await rm(file, { force: true });
    },
    async key() {
      const key = await load();
      if (!key) throw httpError(401, 'Connect Claude first (Connectors).');
      return key;
    },
  };
}
