#!/usr/bin/env node
// Builds the static playground website into site/ (or the folder given).
import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const REPO = 'https://github.com/TheVaibhavKapoor/vizz-ppt-intelligence';
const CSP = "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'self'";
const IMAGES = ['cover', 'summary', 'exhibit', 'mekko', 'trend', 'priorities'];
/** Server-only modules that must never reach the website. */
const SERVER_ONLY = new Set(['ai.js', 'agents.js', 'chatgpt.js', 'claudekey.js', 'connect.js', 'images.js', 'local.js', 'mcp.js', 'server.js', 'store.js']);

export async function buildSite(out = join(root, 'site')) {
  await rm(out, { recursive: true, force: true });
  for (const dir of ['public', 'src', 'playground', 'vendor', 'img']) await mkdir(join(out, dir), { recursive: true });

  for (const name of await readdir(join(root, 'public'))) {
    if (name.endsWith('.js') && name !== 'landing.js') await cp(join(root, 'public', name), join(out, 'public', name));
  }
  // The browser version of the data layer takes the place of the server calls.
  await writeFile(join(out, 'public/api.js'), "export { api, download, hosted } from '../playground/api.js';\n");
  await cp(join(root, 'playground/api.js'), join(out, 'playground/api.js'));

  for (const name of await readdir(join(root, 'src'))) {
    if (SERVER_ONLY.has(name)) continue;
    const code = (await readFile(join(root, 'src', name), 'utf8'))
      .replace(/from 'pptxgenjs'/g, "from '../vendor/pptxgenjs.js'")
      .replace(/from 'jszip'/g, "from '../vendor/jszip.js'");
    await writeFile(join(out, 'src', name), code);
  }

  await cp(join(root, 'node_modules/pptxgenjs/dist/pptxgen.bundle.js'), join(out, 'vendor/pptxgen.bundle.js'));
  await writeFile(join(out, 'vendor/pptxgenjs.js'), 'export default globalThis.PptxGenJS;\n');
  await writeFile(join(out, 'vendor/jszip.js'), 'export default globalThis.JSZip;\n');

  await cp(join(root, 'public/style.css'), join(out, 'style.css'));
  await cp(join(root, 'assets/favicon.png'), join(out, 'favicon.png'));
  await cp(join(root, 'examples/advisory-brief.md'), join(out, 'sample.md'));
  await writeFile(join(out, '.nojekyll'), '');

  const secure = (page) => page.replace('<meta charset="utf-8">', `<meta charset="utf-8">\n  <meta http-equiv="Content-Security-Policy" content="${CSP}">\n  <meta name="description" content="Paste your content and get an editable PowerPoint with charts, findings and source notes.">`)
    .replace(/(href|src)="\/(?!\/)/g, '$1="');

  // The workspace: the app itself, running in the browser.
  const workspace = secure(await readFile(join(root, 'public/index.html'), 'utf8'))
    .replace('href="welcome" data-landing', 'href="index.html" data-landing')
    .replace('<script type="module" src="app.js"></script>', '<script src="vendor/pptxgen.bundle.js"></script>\n  <script type="module" src="public/app.js"></script>');
  await writeFile(join(out, 'workspace.html'), workspace);

  // The landing page, with its pictures and sample files.
  const landing = secure(await readFile(join(root, 'public/landing.html'), 'utf8'))
    .replace(/href="\.\/(#[a-z]+)?" data-workspace/g, 'href="workspace.html$1" data-workspace');
  await writeFile(join(out, 'index.html'), landing);
  await cp(join(root, 'public/landing.css'), join(out, 'landing.css'));
  await cp(join(root, 'public/landing.js'), join(out, 'landing.js'));
  for (const name of IMAGES) await cp(join(root, `docs/screenshots/demo-${name}.png`), join(out, `img/${name}.png`));
  await cp(join(root, 'docs/demos/vizz-sample-deck.pptx'), join(out, 'vizz-sample-deck.pptx'));
  return out;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  console.log(`Website built in ${await buildSite(process.argv[2])}`);
}
