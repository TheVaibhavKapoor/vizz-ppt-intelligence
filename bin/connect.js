#!/usr/bin/env node
import { fileURLToPath } from 'node:url';

const server = fileURLToPath(new URL('./mcp.js', import.meta.url)).replace(/\\/g, '/');
console.log(`Connect your AI to Vizz PPT Intelligence (keep "npm start" running to edit decks).

Claude Code:
  claude mcp add --scope user vizz -- node "${server}"

Codex:
  codex mcp add vizz -- node "${server}"

Claude Desktop, Cursor and other MCP apps (add to their MCP settings file):
${JSON.stringify({ mcpServers: { vizz: { command: 'node', args: [server] } } }, null, 2)}

Then ask: "Design a board deck in Vizz from this content: ..."`);
