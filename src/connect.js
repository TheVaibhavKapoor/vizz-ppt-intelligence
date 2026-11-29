// Lets the user's own Claude Code or Codex use Vizz. The user signs in inside that official
// tool; Vizz never sees, stores or passes on any sign-in.
import { fileURLToPath } from 'node:url';
import { findCommand, runCli } from './ai.js';
import { httpError } from './store.js';

const server = fileURLToPath(new URL('../bin/mcp.js', import.meta.url));
const TOOLS = {
  claude: { add: ['mcp', 'add', '--scope', 'user', 'vizz', '--', 'node', server] },
  codex: { add: ['mcp', 'add', 'vizz', '--', 'node', server] },
};
const defaults = { run: (command, args) => runCli({ command, args }, ''), find: findCommand };

export async function connectStatus(deps = {}) {
  const { run, find } = { ...defaults, ...deps };
  const entries = await Promise.all(Object.keys(TOOLS).map(async (tool) => {
    const installed = !!find(tool);
    const connected = installed && await run(tool, ['mcp', 'get', 'vizz']).then(() => true, () => false);
    return [tool, { installed, connected }];
  }));
  return Object.fromEntries(entries);
}

export async function connect(tool, deps = {}) {
  const { run, find } = { ...defaults, ...deps };
  if (!Object.hasOwn(TOOLS, tool)) throw httpError(400, `Unknown tool "${tool}"`);
  if (!find(tool)) throw httpError(400, `"${tool}" is not installed on this computer`);
  await run(tool, TOOLS[tool].add);
  return { connected: true };
}
