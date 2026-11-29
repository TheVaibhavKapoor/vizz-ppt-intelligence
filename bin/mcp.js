#!/usr/bin/env node
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { createStore } from '../src/store.js';
import { createMcpHandler } from '../src/mcp.js';

const data = process.env.VIZZ_DATA || fileURLToPath(new URL('../data/', import.meta.url));
const handle = createMcpHandler(createStore(data), { url: `http://localhost:${Number(process.env.PORT) || 4321}` });
const send = (message) => process.stdout.write(`${JSON.stringify(message)}\n`);

// One JSON message per line, answered in order.
let queue = Promise.resolve();
createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return;
  queue = queue.then(async () => {
    let message;
    try {
      message = JSON.parse(line);
    } catch {
      return send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } });
    }
    const reply = await handle(message);
    if (reply) send(reply);
  }).catch((e) => console.error(e));
});
