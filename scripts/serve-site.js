#!/usr/bin/env node
// Previews the built website on this computer, under the same kind of sub-folder GitHub Pages uses.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../site/', import.meta.url));
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.md': 'text/markdown; charset=utf-8', '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation' };
const port = Number(process.env.PORT) || 4322;

http.createServer(async (req, res) => {
  const path = decodeURIComponent(req.url.split('?')[0]).replace(/^\/vizz\/?/, '') || 'index.html';
  const file = normalize(join(root, path));
  try {
    if (!file.startsWith(normalize(root + sep))) throw new Error('outside');
    const data = await readFile(file);
    res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(data);
  } catch {
    res.writeHead(404).end('Not found');
  }
}).listen(port, '127.0.0.1', () => console.log(`Website preview at http://localhost:${port}/vizz/`));
