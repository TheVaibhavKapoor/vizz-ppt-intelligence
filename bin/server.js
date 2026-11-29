#!/usr/bin/env node
import { fileURLToPath } from 'node:url';
import { createStore } from '../src/store.js';
import { createServer } from '../src/server.js';

const port = Number(process.env.PORT) || 4321;
const data = process.env.VIZZ_DATA || fileURLToPath(new URL('../data/', import.meta.url));

// Listens on this computer only; it is not reachable from the network.
createServer({ store: createStore(data) }).listen(port, '127.0.0.1', () => {
  console.log(`Vizz PPT Intelligence is running at http://localhost:${port}`);
});
