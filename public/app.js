import { h, renderSlide, renderElement, PAGE } from './render.js';
import { ICONS } from './icons.js';
import { api, download, hosted } from './api.js';

const view = document.getElementById('view');
const status = document.getElementById('status');
let leave = async () => {}; // run before switching screens

function say(message, isError = false) {
  status.textContent = message;
  status.className = isError ? 'error' : '';
}

const guard = (fn) => async (...args) => {
  try { await fn(...args); } catch (e) { say(e.message, true); }
};

const readAs = (file, how) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result);
  reader.onerror = () => reject(new Error('Could not read the file'));
  reader[how](file);
});

const field = (label, control, hint) => h('label', { className: 'field' }, h('span', {}, label), control, hint ? h('small', {}, hint) : null);
const option = (value, label) => h('option', { value }, label);
const button = (label, onclick, extra = {}) => h('button', { type: 'button', onclick, ...extra }, label);

/** A slide shown large in a dialog, so labels and footnotes can be read. */
function inspect(slide) {
  const dialog = h('dialog', { className: 'zoomed', onclick: () => dialog.close(), onclose: () => dialog.remove() },
    renderSlide(slide, Math.min(1200, window.innerWidth - 60)), h('small', {}, 'Click anywhere or press Esc to close'));
  document.body.append(dialog);
  dialog.showModal();
}

/** Text that can be copied with one press. */
function copyable(text) {
  return h('div', { className: 'copy' }, h('pre', {}, text), button('Copy', guard(async () => {
    await navigator.clipboard.writeText(text);
    say('Copied');
  })));
}

/* ---------- New deck ---------- */

async function home() {
  const [templates, ai, choices, gpt, claudeKey] = await Promise.all([api('GET', 'templates'), api('GET', 'ai'), api('GET', 'styles'), api('GET', 'chatgpt'), api('GET', 'claude')]);

  /* Style, color and brand */
  let color = choices.palettes[0].id;
  let style = choices.styles[0].id;
  const brands = templates.filter((t) => t.id.startsWith('custom-'));
  const brandSelect = h('select', { onchange: () => look() }, option('', 'No brand template'), brands.map((t) => option(t.id, t.name)));
  const own = [choices.palettes[0].primary, choices.palettes[0].accent].map((value, i) => h('input', { type: 'color', value: value.toLowerCase(), 'aria-label': i ? 'Accent color' : 'Main color', onchange: () => { color = 'own'; brandSelect.value = ''; look(); } }));
  const swatches = h('div', { className: 'palette' }, choices.palettes.map((p) => h('button', {
    type: 'button', className: 'swatch', 'data-id': p.id, onclick: () => { color = p.id; brandSelect.value = ''; look(); },
  }, h('span', { style: { background: p.primary } }), h('span', { style: { background: p.accent } }), p.name)));
  const styleCards = h('div', { className: 'styles', role: 'radiogroup', 'aria-label': 'Presentation style' }, choices.styles.map((s) => h('button', {
    type: 'button', role: 'radio', className: 'style-card', 'data-id': s.id, onclick: () => { style = s.id; look(); },
  }, h('strong', {}, s.name), h('small', {}, s.description))));
  /** The current color, style and brand, as the engine expects them. */
  const choice = () => ({
    deckStyle: style,
    brandId: brandSelect.value || undefined,
    color: brandSelect.value ? undefined : color === 'own' ? { primary: own[0].value, accent: own[1].value } : color,
  });

  /* Preview */
  const big = h('button', { type: 'button', className: 'big', 'aria-label': 'Enlarge preview' });
  const strip = h('div', { className: 'strip' });
  let shown = 0;
  let latest = 0;
  const look = guard(async () => {
    for (const b of swatches.children) b.setAttribute('aria-pressed', String(!brandSelect.value && b.dataset.id === color));
    for (const b of styleCards.children) b.setAttribute('aria-checked', String(b.dataset.id === style));
    const mine = ++latest;
    const deck = await api('POST', 'preview', choice());
    if (mine !== latest) return;
    const text = (s) => s.elements.map((e) => e.text ?? '').join(' ');
    const summary = deck.slides.find((s) => /Executive summary|Summary of findings/i.test(text(s)));
    const exhibit = deck.slides.find((s) => s.elements.some((e) => e.type === 'chart') || /What it means/.test(text(s))) ?? deck.slides.at(-1);
    const views = [['Cover', deck.slides[0]], ['Exhibit', exhibit], ['Summary', summary]].filter(([, s]) => s);
    shown = Math.min(shown, views.length - 1);
    const paint = () => {
      const width = Math.max(260, Math.min(520, big.parentElement.clientWidth - 4));
      big.replaceChildren(renderSlide(views[shown][1], width));
      big.onclick = () => inspect(views[shown][1]);
      strip.replaceChildren(...views.map(([name, s], i) => h('button', { type: 'button', 'aria-current': String(i === shown), onclick: () => { shown = i; paint(); } }, renderSlide(s, 130), h('small', {}, name))));
    };
    paint();
  });

  /* Source material */
  const brief = h('input', { type: 'text', placeholder: 'e.g. Case for a second warehouse, for the leadership team' });
  const content = h('textarea', { rows: 14, id: 'source', placeholder: 'Paste notes, a report or spreadsheet rows.\n\n## Slide heading\n- bullet point\n| Region | Sales |\n| North | 40 |' });
  let filename = '';
  const file = h('input', { type: 'file', hidden: true, accept: '.txt,.md,.markdown,.csv,.json,.docx', onchange: guard(async () => {
    const f = file.files[0];
    if (!f) return;
    if (f.size > 5 * 1024 * 1024) throw new Error('Attachments are limited to 5 MB');
    const base64 = String(await readAs(f, 'readAsDataURL')).split(',')[1] ?? '';
    content.value = (await api('POST', 'extract', { filename: f.name, base64 })).text;
    filename = f.name;
    file.value = '';
    say(`Added ${f.name}`);
  }) });
  const sample = button('Try sample', guard(async () => {
    const res = await fetch(hosted ? 'sample.md' : '/sample.md');
    if (!res.ok) throw new Error('The sample could not be loaded');
    content.value = await res.text();
    filename = '';
    say('Sample added. Press Generate deck.');
  }));

  /* Build method */
  const method = h('select', { onchange: () => paintMethod() },
    option('draft', 'Smart design (no AI)'),
    gpt.connected ? option('chatgpt', 'Use my ChatGPT plan') : null,
    claudeKey.connected ? option('claude', 'Use Claude (my API key)') : null,
    option('agents', 'AI agent team: a designer, writer and critic for every slide'),
    option('local', 'Local AI model on this computer (free)'),
    option('terminal', 'My AI builds it from my terminal'),
    option('cli', 'This app runs my AI command-line tool'),
    option('api', 'API key or local model'));
  // The hosted playground runs in the browser, where only Smart design is available.
  if (hosted) for (const extra of [...method.options].filter((o) => o.value !== 'draft')) extra.remove();
  const count = h('input', { type: 'number', min: 3, max: 40, value: 10 });
  const research = h('input', { type: 'checkbox' });
  const cliTool = h('select', {}, ai.cli.claudeAllowed ? option('claude', `Claude Code${ai.cli.claude ? '' : ' (not found)'}`) : null, option('codex', `Codex${ai.cli.codex ? '' : ' (not found)'}`));
  const acknowledged = h('input', { type: 'checkbox' });
  const apiProvider = h('select', { onchange: () => paintMethod() }, option('anthropic', 'Claude API'), option('openai', 'OpenAI or compatible (incl. local Ollama)'));
  const localModel = h('select', {}, ai.local.models.map((name) => option(name, name)));
  const engine = h('select', { onchange: () => paintMethod() }, option('local', 'Local model (free)'), option('anthropic', 'Claude API'), option('openai', 'OpenAI or compatible'), option('codex', 'Codex command-line tool'), gpt.connected ? option('chatgpt', 'My ChatGPT plan') : null, claudeKey.connected ? option('claude', 'My connected Claude key') : null);
  const imageModel = h('input', { type: 'text', placeholder: 'leave empty for no pictures' });
  const imageKey = h('input', { type: 'password', autocomplete: 'off' });
  const imageUrl = h('input', { type: 'url', placeholder: 'https://api.openai.com/v1' });
  const apiKey = h('input', { type: 'password', autocomplete: 'off' });
  const gptModel = h('select', {}, gpt.models.map((m) => option(m.id, m.name)));
  /** Shown wherever the user's ChatGPT plan is about to be used. */
  const planNote = () => h('p', { className: 'notice' }, 'Using ChatGPT plan. ', h('a', { href: 'https://chatgpt.com/settings/usage', target: '_blank', rel: 'noopener' }, 'Manage usage'));
  const model = h('input', { type: 'text' });
  const baseUrl = h('input', { type: 'url', placeholder: 'https://api.openai.com/v1' });
  const options = h('div', { className: 'options' });
  const submit = h('button', { type: 'submit', className: 'primary generate' }, 'Generate deck');

  function paintMethod() {
    const m = method.value;
    const openai = m === 'agents' ? engine.value === 'openai' : apiProvider.value === 'openai';
    model.placeholder = openai ? 'model name (required)' : 'claude-opus-5-5';
    submit.hidden = m === 'terminal';
    const shared = [field('Number of slides', count), h('label', { className: 'check' }, research, 'Research the topic on the web')];
    options.replaceChildren(...(m === 'draft' ? [h('p', { className: 'hint' }, hosted
      ? 'Builds charts and findings from your material, inside this browser. To use your own AI, run Vizz on your computer.'
      : 'Builds charts and exhibits from your material and calculates findings from the supplied figures. Runs locally.')]
      : m === 'claude' ? [h('p', { className: 'notice' }, `Using your Claude API key ${claudeKey.hint}. Anthropic bills this to your account.`), ...shared,
        h('p', { className: 'hint' }, 'Your content is sent to Anthropic to write the slides.')]
      : m === 'chatgpt' ? [planNote(), field('Model', gptModel), field('Number of slides', count),
        h('p', { className: 'hint' }, 'Your content is sent to OpenAI to write the slides.')]
      : m === 'agents' ? [
        h('p', {}, 'Each slide gets its own agents, then a fact check. This makes several AI calls per slide, so paid services cost more.'),
        field('Powered by', engine),
        engine.value === 'chatgpt' ? planNote() : null,
        engine.value === 'chatgpt' ? field('Model', gptModel) : null,
        engine.value === 'local' ? (ai.local.models.length ? field('Model', localModel) : h('p', {}, 'No local model found. Install Ollama, then run: ollama pull qwen2.5:3b')) : null,
        engine.value === 'anthropic' || engine.value === 'openai' ? field('API key', apiKey, 'Used for this request only, never saved.') : null,
        engine.value === 'anthropic' || engine.value === 'openai' ? field('Model', model, engine.value === 'openai' ? 'Required' : 'Leave empty for the default') : null,
        engine.value === 'openai' ? field('Server address', baseUrl) : null,
        engine.value === 'codex' ? h('label', { className: 'check warn' }, acknowledged, 'I understand this uses my own plan and the account risk is mine.') : null,
        h('h3', {}, 'Image agent (optional, paid service)'),
        field('Image model', imageModel, 'The name of an image model on the service below.'),
        field('Image API key', imageKey, ai.keys.openai ? 'Leave empty to use the key already set on this computer.' : 'Used for this request only.'),
        field('Image server address', imageUrl),
      ] : m === 'local' ? (ai.local.models.length
        ? [field('Model', localModel, 'Small models can write weak headlines. A slide with figures that are not in your content is replaced by the smart design.')]
        : [h('p', {}, ai.local.running ? 'Ollama is running but has no model. Add one with:' : 'No local model is running. Install Ollama from ollama.com (needs several GB of free disk space), then run:'), h('pre', {}, 'ollama pull qwen2.5:3b'), h('p', {}, 'Reload this page afterwards.')])
      : m === 'terminal' ? [h('p', {}, 'Connect your tool once, then ask it for a deck. It appears under Recent decks.'), h('a', { href: '#connect' }, 'Open Connectors')]
      : m === 'cli' ? [
        field('AI tool', cliTool), ...shared,
        h('label', { className: 'check warn' }, acknowledged, 'I understand this uses my own plan, that provider terms may not allow it (Anthropic restricts third-party apps from using Claude plans), and that the account risk is mine.'),
      ] : [
        field('Service', apiProvider),
        field('API key', apiKey, (openai ? ai.keys.openai : ai.keys.anthropic) ? 'Leave empty to use the key already set on this computer.' : 'Used for this request only, never saved. Not needed for a local model.'),
        field('Model', model),
        openai ? field('Server address', baseUrl, 'For Ollama: http://localhost:11434/v1') : null,
        ...shared,
      ]).filter(Boolean));
  }

  const form = h('form', { onsubmit: guard(async (event) => {
    event.preventDefault();
    submit.disabled = true;
    try {
      let deck;
      if (method.value === 'draft') {
        say('Building slides…');
        deck = await api('POST', 'decks', { text: content.value.trim() ? content.value : brief.value, filename, ...choice() });
      } else if (method.value === 'agents') {
        say('The agent team is working through your slides. This can take several minutes…');
        const chosen = engine.value;
        deck = await api('POST', 'generate', {
          connection: 'agents', engine: chosen, ...choice(), brief: brief.value, content: content.value, acknowledged: acknowledged.checked,
          apiKey: apiKey.value, model: chosen === 'local' ? localModel.value : chosen === 'chatgpt' ? gptModel.value : model.value.trim(),
          baseUrl: chosen === 'openai' ? baseUrl.value.trim() : undefined,
          images: imageModel.value.trim() ? { model: imageModel.value.trim(), apiKey: imageKey.value, baseUrl: imageUrl.value.trim() } : undefined,
        });
        const rejected = (deck.report ?? []).filter((r) => /rejected|no picture|no answer/.test(r.note));
        if (rejected.length) alert(`The deck is ready. ${rejected.length} agent suggestions were not used:\n\n${rejected.slice(0, 8).map((r) => `Slide ${r.slide}, ${r.agent}: ${r.note}`).join('\n')}`);
      } else if (method.value === 'claude') {
        say('Claude is writing the deck. This can take a few minutes…');
        deck = await api('POST', 'generate', { connection: 'claude', ...choice(), brief: brief.value, content: content.value, slideCount: Number(count.value), research: research.checked });
      } else if (method.value === 'chatgpt') {
        say('ChatGPT is writing the deck. This can take a few minutes…');
        deck = await api('POST', 'generate', { connection: 'chatgpt', model: gptModel.value, ...choice(), brief: brief.value, content: content.value, slideCount: Number(count.value) });
      } else if (method.value === 'local') {
        say('The local model is designing the deck. This can take several minutes…');
        deck = await api('POST', 'generate', { connection: 'local', model: localModel.value, ...choice(), brief: brief.value, content: content.value });
      } else {
        say('Your AI is writing the deck. This can take several minutes…');
        const cli = method.value === 'cli';
        deck = await api('POST', 'generate', {
          connection: method.value, provider: cli ? cliTool.value : apiProvider.value, ...choice(),
          brief: brief.value, content: content.value, slideCount: Number(count.value), research: research.checked,
          acknowledged: acknowledged.checked, apiKey: cli ? undefined : apiKey.value, model: model.value.trim(),
          baseUrl: apiProvider.value === 'openai' ? baseUrl.value.trim() : undefined,
        });
      }
      say('');
      location.hash = `deck/${deck.id}`;
    } finally {
      submit.disabled = false;
    }
  }) },
  h('div', { className: 'label-row' }, h('label', { htmlFor: 'source' }, h('h2', {}, 'Source material')), button('Upload file', () => file.click()), sample, file),
  content, h('small', { className: 'hint' }, 'Text, Markdown, CSV, JSON or Word, up to 5 MB.'),
  field('What is this deck for? (optional)', brief),
  h('h2', {}, 'Presentation style'), styleCards,
  h('h2', {}, 'Palette'), swatches,
  h('div', { className: 'row' }, h('span', {}, 'Your own colors:'), own),
  field('Or use a brand template', brandSelect, brands.length ? '' : 'None saved yet. Make one under Brand templates.'),
  h('h2', {}, 'Build method'), field('Method', method), options, submit);

  const preview = h('details', { className: 'style-preview', open: window.innerWidth > 860 },
    h('summary', {}, 'Style preview'), h('small', { className: 'hint' }, 'Uses sample data. Click the slide to read it full size.'), big, strip);

  view.replaceChildren(h('div', { className: 'home' },
    h('div', {},
      h('h1', {}, 'Create a presentation'),
      hosted ? h('p', { className: 'notice' }, 'Playground: your content stays in this browser. Nothing is uploaded, and decks are saved only on this device.') : null,
      form),
    preview));
  paintMethod();
  preview.addEventListener('toggle', () => { if (preview.open) look(); });
  await look();
}

/* ---------- Recent decks ---------- */

async function recent() {
  const decks = await api('GET', 'decks');
  view.replaceChildren(h('div', { className: 'page' },
    h('h1', {}, 'Recent decks'),
    decks.length ? h('ul', { className: 'decks' }, decks.map((d) => h('li', {},
      h('a', { href: `#deck/${d.id}` }, d.title), h('small', {}, `${d.slides} slides`), h('small', {}, new Date(d.updatedAt).toLocaleString()),
      button('Delete', guard(async () => {
        if (!confirm(`Delete "${d.title}"? This cannot be undone.`)) return;
        await api('DELETE', `decks/${d.id}`);
        await route();
      })))))
      : h('p', {}, 'No decks yet. ', h('a', { href: '#home' }, 'Create one.')),
    button('Refresh', () => route())));
}

/* ---------- Connectors ---------- */

const PROMPT = 'Use Vizz to turn this quarterly report into an Advisory brief with an executive summary, regional performance exhibits, and source notes.';
const MANUAL = 'claude mcp add --scope user vizz -- node "$PWD/bin/mcp.js"\ncodex mcp add vizz -- node "$PWD/bin/mcp.js"';
const RUN_LOCALLY = 'git clone https://github.com/TheVaibhavKapoor/vizz-ppt-intelligence.git\ncd vizz-ppt-intelligence\nnpm install\nnpm start';
const outside = (href, label) => h('a', { href, target: '_blank', rel: 'noopener' }, label);

/** Waits for the user to finish signing in on OpenAI's page. */
async function waitForChatGPT(isCurrent) {
  for (let i = 0; i < 300 && isCurrent(); i++) {
    await new Promise((resolve) => setTimeout(resolve, 2000));
    const state = await api('GET', 'chatgpt');
    if (!state.pending) return state;
  }
  return null;
}

function welcome() {
  const dialog = h('dialog', { className: 'welcome', onclose: () => dialog.remove() },
    h('h2', {}, "You're using your ChatGPT plan"),
    h('p', {}, 'Decks you ask ChatGPT to write count toward your plan limits.'),
    h('p', {}, outside('https://chatgpt.com/settings/usage', 'Manage usage')),
    h('button', { type: 'button', className: 'primary', onclick: () => dialog.close() }, 'Got it'));
  document.body.append(dialog);
  dialog.showModal();
}

async function connectScreen(focus) {
  const page = h('div', { className: 'page' }, h('h1', {}, 'Connectors'),
    h('p', {}, 'Connect your own AI. You always sign in on the provider\'s own page; Vizz never sees your password.'));
  view.replaceChildren(page);
  const here = location.hash;
  let tools = null;
  let gpt = { connected: false };
  let claudeKey = { connected: false };
  if (!hosted) {
    say('Checking your connections…');
    [tools, gpt, claudeKey] = await Promise.all([api('GET', 'connect'), api('GET', 'chatgpt'), api('GET', 'claude')]);
    say('');
  }
  const section = (id, title, ...body) => h('section', { className: 'tool', id: `tool-${id}` }, h('h2', {}, title), ...body);

  /* ChatGPT */
  const signIn = button('Continue with ChatGPT', guard(async () => {
    signIn.disabled = true;
    const { url } = await api('POST', 'chatgpt', { action: 'signin' });
    waiting.replaceChildren('Finish signing in on the ChatGPT page that opened. ', outside(url, 'Open it again'));
    const state = await waitForChatGPT(() => location.hash === here);
    if (!state) return;
    await connectScreen('chatgpt');
    if (state.connected) welcome();
  }), { className: 'primary' });
  const waiting = h('p', { className: 'hint', role: 'status' });
  const chatgpt = hosted
    ? section('chatgpt', 'ChatGPT',
      h('p', {}, 'Signing in with ChatGPT works when Vizz runs on your computer. OpenAI approves hosted websites separately, so this online version cannot offer it yet.'),
      h('p', {}, outside('https://openai.com/form/sign-in-with-chatgpt-interest/', 'OpenAI interest form for hosted apps')))
    : gpt.connected
      ? section('chatgpt', 'ChatGPT',
        h('p', { className: 'notice' }, `Using ChatGPT plan${gpt.email ? `, signed in as ${gpt.email}` : ''}. `, outside('https://chatgpt.com/settings/usage', 'Manage usage')),
        gpt.modelError ? h('p', { className: 'warn' }, gpt.modelError) : h('p', {}, 'On New deck, choose "Use my ChatGPT plan" as the build method.'),
        h('div', { className: 'row' }, h('a', { href: '#home' }, 'Create a deck'), button('Disconnect', guard(async () => {
          await api('POST', 'chatgpt', { action: 'signout' });
          await connectScreen('chatgpt');
        }))))
      : section('chatgpt', 'ChatGPT',
        h('p', {}, 'Sign in to let Vizz write decks using your ChatGPT plan. Availability depends on OpenAI and your plan.'),
        gpt.error ? h('p', { className: 'warn' }, gpt.error) : null, signIn, waiting);

  /* Claude, and Codex as an outside tool */
  const tool = (id, title, name, signInText) => {
    const found = tools?.[id];
    if (!found) return section(id, title, h('p', {}, 'Set this up with Vizz running on your computer.'), copyable(signInText));
    const state = !found.installed ? `${name} is not installed on this computer.` : found.connected ? `${name} is connected to Vizz.` : `${name} is installed but not connected.`;
    return section(id, title, h('p', {}, state),
      found.installed && !found.connected ? button(`Connect ${name}`, guard(async () => {
        await api('POST', 'connect', { tool: id });
        await connectScreen(id);
        say(`${name} is connected`);
      }), { className: 'primary' }) : null,
      h('p', { className: 'hint' }, `Sign in inside ${name} with this command, then ask it for a deck:`), copyable(signInText));
  };
  // Claude: the subscription works through Claude Code; inside Vizz it needs an API key.
  const claude = tool('claude', 'Claude', 'Claude Code', 'claude auth login');
  claude.querySelector('h2').after(h('h3', {}, 'Use your Claude subscription'));
  const keyInput = h('input', { type: 'password', autocomplete: 'off', placeholder: 'sk-ant-…', 'aria-label': 'Claude API key' });
  const keyForm = h('form', { className: 'key-form', onsubmit: guard(async (event) => {
    event.preventDefault();
    say('Checking the key…');
    await api('POST', 'claude', { action: 'connect', key: keyInput.value });
    keyInput.value = '';
    await connectScreen('claude');
    say('Claude is connected');
  }) }, keyInput, h('button', { type: 'submit', className: 'primary' }, 'Connect Claude'));
  claude.append(h('h3', {}, 'Use Claude inside Vizz'), ...(hosted
    ? [h('p', {}, 'Connect a Claude API key with Vizz running on your computer. This website never asks for keys.')]
    : claudeKey.connected
      ? [h('p', { className: 'notice' }, `Connected with API key ${claudeKey.hint}. On New deck, choose "Use Claude (my API key)".`),
        button('Disconnect', guard(async () => {
          await api('POST', 'claude', { action: 'disconnect' });
          await connectScreen('claude');
        }))]
      : [h('p', {}, '1. ', outside('https://console.anthropic.com/settings/keys', 'Create an API key in the Claude Console'), '. API use is billed separately from a subscription.'),
        h('p', {}, '2. Paste it here. It is saved only on this computer.'), keyForm]),
  h('p', { className: 'hint' }, 'There is no "Sign in with Claude" button because Anthropic does not permit other apps to offer it. ',
    outside('https://code.claude.com/docs/en/legal-and-compliance', 'Their policy')));

  page.append(...[chatgpt, claude, tool('codex', 'Codex', 'Codex', 'codex login'),
    section('manual', 'Manual setup for any MCP client', hosted ? copyable(RUN_LOCALLY) : null, copyable(MANUAL), h('p', {}, 'Then ask:'), copyable(PROMPT))].filter(Boolean));
  if (focus) document.getElementById(`tool-${focus}`)?.scrollIntoView({ block: 'start' });
}

/* ---------- Brand templates ---------- */

async function brand() {
  const templates = await api('GET', 'templates');
  const mine = templates.filter((t) => t.id.startsWith('custom-'));
  let logo = '';
  let logoRatio = 1;
  let editingId;
  const name = h('input', { type: 'text', required: true, maxLength: 60 });
  const style = h('select', {}, option('rule', 'Thin rule under title'), option('bar', 'Accent bar beside title'), option('band', 'Solid title band'), option('plain', 'Minimal'));
  const labels = { primary: 'Main color', accent: 'Accent', background: 'Background', surface: 'Panels', text: 'Text', muted: 'Secondary text' };
  const colors = Object.fromEntries(Object.keys(labels).map((k) => [k, h('input', { type: 'color', value: templates[0].colors[k].toLowerCase() })]));
  const fonts = ['Arial', 'Calibri', 'Georgia', 'Times New Roman', 'Verdana', 'Trebuchet MS', 'Segoe UI'];
  const headingFont = h('select', {}, fonts.map((f) => option(f, f)));
  const bodyFont = h('select', {}, fonts.map((f) => option(f, f)));
  const footer = h('input', { type: 'text', maxLength: 80 });
  const preview = h('div', { className: 'preview' });
  const draft = () => ({
    id: editingId, name: name.value || 'My brand', style: style.value, headingFont: headingFont.value, bodyFont: bodyFont.value, footer: footer.value, logo, logoRatio,
    colors: Object.fromEntries(Object.entries(colors).map(([k, i]) => [k, i.value])),
  });
  let timer;
  const refresh = () => {
    clearTimeout(timer);
    timer = setTimeout(guard(async () => {
      const deck = await api('POST', 'preview', { template: draft() });
      preview.replaceChildren(...deck.slides.map((s) => h('button', { type: 'button', className: 'big', 'aria-label': 'Enlarge slide', onclick: () => inspect(s) }, renderSlide(s, Math.min(480, window.innerWidth - 60)))));
    }), 150);
  };
  const file = h('input', { type: 'file', accept: 'image/png,image/jpeg', onchange: guard(async () => {
    const f = file.files[0];
    if (!f) return;
    if (f.size > 1024 * 1024) throw new Error('Use a logo under 1 MB');
    logo = String(await readAs(f, 'readAsDataURL'));
    const img = new Image();
    img.src = logo;
    await img.decode();
    logoRatio = img.width / img.height;
    refresh();
  }) });

  function load(t) {
    editingId = t.id;
    name.value = t.name;
    style.value = t.style;
    headingFont.value = t.headingFont;
    bodyFont.value = t.bodyFont;
    footer.value = t.footer;
    logo = t.logo ?? '';
    logoRatio = t.logoRatio ?? 1;
    for (const [k, input] of Object.entries(colors)) input.value = t.colors[k].toLowerCase();
    refresh();
  }

  const form = h('form', { oninput: refresh, onsubmit: guard(async (event) => {
    event.preventDefault();
    const saved = await api('POST', 'templates', draft());
    await brand();
    say(`Saved "${saved.name}". Pick it on the New deck screen.`);
  }) },
  h('h1', {}, 'Brand templates'),
  field('Name', name), field('Logo', file, 'PNG or JPG under 1 MB'),
  h('div', { className: 'swatches' }, Object.entries(colors).map(([k, input]) => field(labels[k], input))),
  field('Layout style', style), field('Heading font', headingFont), field('Body font', bodyFont), field('Footer text', footer),
  h('button', { type: 'submit', className: 'primary' }, 'Save template'),
  h('h2', {}, 'Your templates'),
  mine.length ? h('ul', { className: 'decks' }, mine.map((t) => h('li', {}, h('span', {}, t.name),
    button('Edit', () => load(t)),
    button('Delete', guard(async () => {
      if (!confirm(`Delete template "${t.name}"? Existing decks keep their look.`)) return;
      await api('DELETE', `templates/${t.id}`);
      await brand();
    })))))
    : h('p', {}, 'None yet.'));

  view.replaceChildren(h('div', { className: 'brand' }, form, h('div', {}, h('h2', {}, 'Live preview'), preview)));
  refresh();
}

/* ---------- Editor ---------- */

async function editor(id) {
  let deck = await api('GET', `decks/${id}`);
  let current = 0;
  let selected = -1;
  const undo = [];
  const redo = [];
  let dirty = 0; // increases with every change
  let savedAt = 0;
  let saving = null;
  let timer;
  let scale = 70;
  let zoom = 1; // 1 fits the slide to the screen

  const rail = h('ol', { className: 'rail' });
  const stage = h('div', { className: 'stage', tabIndex: 0 });
  const props = h('aside', { className: 'props' });
  const saveState = h('span', { className: 'save-state', role: 'status' }, 'Saved');
  const title = h('input', { type: 'text', className: 'title', value: deck.title, 'aria-label': 'Deck title', onchange: () => change(() => { deck.title = title.value; }) });
  const undoButton = button('Undo', () => step(undo, redo));
  const redoButton = button('Redo', () => step(redo, undo));

  const slide = () => deck.slides[current];
  const element = () => slide().elements[selected];
  const snapshot = () => JSON.stringify({ title: deck.title, slides: deck.slides });

  async function save() {
    clearTimeout(timer);
    while (saving) await saving;
    if (savedAt === dirty) return;
    const sending = dirty;
    saving = (async () => {
      try {
        const result = await api('PUT', `decks/${id}`, deck);
        deck.revision = result.revision;
        savedAt = sending;
        if (savedAt === dirty) saveState.textContent = 'Saved';
      } catch (e) {
        saveState.textContent = 'Not saved';
        say(e.status === 409 ? 'Changed elsewhere (by your AI or another tab). Reload the page to get the latest.' : `Not saved: ${e.message}`, true);
        throw e;
      }
    })();
    try { await saving; } finally { saving = null; }
  }

  function touched() {
    dirty++;
    saveState.textContent = 'Saving…';
    clearTimeout(timer);
    timer = setTimeout(() => save().catch(() => {}), 700);
  }

  /** Every edit goes through here so it can be undone and saved. */
  function change(mutate) {
    undo.push(snapshot());
    if (undo.length > 60) undo.shift();
    redo.length = 0;
    mutate();
    touched();
    draw();
  }

  function step(from, to) {
    if (!from.length) return;
    to.push(snapshot());
    Object.assign(deck, JSON.parse(from.pop()));
    current = Math.min(current, deck.slides.length - 1);
    selected = -1;
    title.value = deck.title;
    touched();
    draw();
  }

  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

  function drag(event, index, resize) {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    stage.focus();
    if (selected !== index) { selected = index; draw(); }
    const e = element();
    const start = { px: event.clientX, py: event.clientY, x: e.x, y: e.y, w: e.w, h: e.h };
    const before = snapshot();
    let moved = false;
    const move = (m) => {
      const dx = (m.clientX - start.px) / scale;
      const dy = (m.clientY - start.py) / scale;
      if (!moved && Math.abs(m.clientX - start.px) + Math.abs(m.clientY - start.py) < 3) return;
      moved = true;
      const snap = (v) => Math.round(v * 20) / 20;
      if (resize) {
        e.w = clamp(snap(start.w + dx), 0.2, PAGE.w - e.x);
        e.h = clamp(snap(start.h + dy), 0.2, PAGE.h - e.y);
      } else {
        e.x = clamp(snap(start.x + dx), 0, PAGE.w - e.w);
        e.y = clamp(snap(start.y + dy), 0, PAGE.h - e.h);
      }
      drawStage();
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      if (!moved) return;
      undo.push(before);
      redo.length = 0;
      touched();
      draw();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }

  function editText(index) {
    selected = index;
    drawStage();
    const e = element();
    if (e.type !== 'text') return;
    const node = stage.querySelectorAll('.slide > .el')[index];
    const area = h('textarea', { className: 'inline', value: e.text, 'aria-label': 'Edit text', style: { fontSize: `${(e.size / 72) * scale}px`, color: e.color, fontFamily: e.font, textAlign: e.align, background: slide().background === '#FFFFFF' ? '#FFFFFF' : 'rgba(127,127,127,.85)' },
      onpointerdown: (ev) => ev.stopPropagation(),
      onkeydown: (ev) => { ev.stopPropagation(); if (ev.key === 'Escape') area.blur(); },
      onblur: () => { if (area.value !== e.text) change(() => { e.text = area.value; }); else draw(); },
    });
    node.replaceChildren(area);
    area.focus();
  }

  const zoomLabel = h('span', { className: 'zoom-label' }, 'Fit');
  function setZoom(value) {
    zoom = clamp(value, 0.5, 3);
    zoomLabel.textContent = zoom === 1 ? 'Fit' : `${Math.round(zoom * 100)}%`;
    drawStage();
  }

  function drawStage() {
    const fit = Math.max(24, Math.min((stage.clientWidth - 32) / PAGE.w, (stage.clientHeight - 32) / PAGE.h));
    scale = fit * zoom;
    const page = h('div', { className: 'slide', style: { width: `${PAGE.w * scale}px`, height: `${PAGE.h * scale}px`, background: slide().background },
      onpointerdown: () => { selected = -1; draw(); } });
    slide().elements.forEach((e, i) => {
      const node = renderElement(e, scale);
      node.addEventListener('pointerdown', (ev) => drag(ev, i, false));
      node.addEventListener('dblclick', () => editText(i));
      if (i === selected) node.classList.add('selected');
      page.append(node);
    });
    if (element()) {
      const e = element();
      page.append(h('div', { className: 'handle', title: 'Resize', style: { left: `${(e.x + e.w) * scale - 7}px`, top: `${(e.y + e.h) * scale - 7}px` }, onpointerdown: (ev) => drag(ev, selected, true) }));
    }
    stage.replaceChildren(page);
  }

  function drawRail() {
    rail.replaceChildren(...deck.slides.map((s, i) => h('li', {}, h('button', { type: 'button', className: 'thumb', 'aria-current': String(i === current), 'aria-label': `Slide ${i + 1}`, onclick: () => { current = i; selected = -1; draw(); } }, renderSlide(s, 150)), h('small', {}, String(i + 1)))));
  }

  const move = (to) => { const [s] = deck.slides.splice(current, 1); deck.slides.splice(to, 0, s); current = to; selected = -1; };

  function control(label, key, type, extra = {}) {
    const e = element();
    const input = type === 'select'
      ? h('select', {}, extra.choices.map((c) => option(c, c)))
      : h('input', { type, ...extra });
    if (type === 'checkbox') input.checked = e[key];
    else input.value = type === 'color' ? e[key].toLowerCase() : e[key];
    input.addEventListener('change', () => change(() => {
      e[key] = type === 'checkbox' ? input.checked : type === 'number' ? Number(input.value) : type === 'color' ? input.value.toUpperCase() : input.value;
    }));
    return type === 'checkbox' ? h('label', { className: 'check' }, input, label) : field(label, input);
  }

  const toLines = (rows) => rows.map((r) => r.join(' | ')).join('\n');
  const fromLines = (text) => text.split('\n').filter((l) => l.trim()).map((l) => l.split('|').map((c) => c.trim()));

  function dataEditor(e) {
    if (e.type === 'table') {
      const area = h('textarea', { rows: 8, value: toLines(e.rows), onchange: () => change(() => {
        const rows = fromLines(area.value);
        const cols = Math.max(0, ...rows.map((r) => r.length));
        if (rows.length) e.rows = rows.map((r) => Array.from({ length: cols }, (_, k) => r[k] ?? ''));
      }) });
      return field('Edit data (one row per line, split with |)', area);
    }
    const area = h('textarea', { rows: 8, value: toLines([['', ...e.categories], ...e.series.map((s) => [s.name, ...s.values])]), onchange: () => {
      const [head, ...rows] = fromLines(area.value);
      const categories = head?.slice(1) ?? [];
      const series = rows.map((r) => ({ name: r[0], values: categories.map((_, k) => Number(String(r[k + 1] ?? '').replace(/,/g, ''))) }));
      if (!categories.length || !series.length || series.some((s) => s.values.some((v) => !Number.isFinite(v)))) return say('Chart data needs a header row of categories, then numbers.', true);
      change(() => Object.assign(e, { categories, series }));
    } });
    return field('Edit data (first row: categories; then name | numbers)', area);
  }

  function drawProps() {
    const e = element();
    if (!e) {
      const background = h('input', { type: 'color', value: slide().background.toLowerCase(), onchange: () => change(() => { slide().background = background.value.toUpperCase(); }) });
      const notes = h('textarea', { rows: 6, value: slide().notes, onchange: () => change(() => { slide().notes = notes.value; }) });
      return props.replaceChildren(h('h3', {}, 'Slide'), field('Background', background), field('Speaker notes', notes),
        h('p', { className: 'hint' }, 'Click an item to change it. Drag to move, drag the corner to resize, double-click text to edit.'));
    }
    const parts = [h('h3', {}, { text: 'Text', rect: 'Box', ellipse: 'Circle', roundRect: 'Rounded box', chevron: 'Arrow step', icon: 'Icon', image: 'Image', table: 'Table', chart: 'Chart' }[e.type])];
    if (e.type === 'chart' || e.type === 'table') parts.push(dataEditor(e));
    if (e.type === 'text') {
      parts.push(control('Size', 'size', 'number', { min: 6, max: 120 }), control('Color', 'color', 'color'), control('Font', 'font', 'text'),
        control('Bold', 'bold', 'checkbox'), control('Italic', 'italic', 'checkbox'), control('Bullets', 'bullets', 'checkbox'),
        control('Align', 'align', 'select', { choices: ['left', 'center', 'right'] }), control('Vertical', 'valign', 'select', { choices: ['top', 'middle', 'bottom'] }),
        button('Edit text', () => editText(selected)));
    }
    if (e.type === 'icon') parts.push(control('Icon', 'name', 'select', { choices: Object.keys(ICONS) }));
    if ('fill' in e) parts.push(control('Fill', 'fill', 'color'));
    if (e.type === 'chart') parts.push(control('Chart type', 'chartType', 'select', { choices: ['bar', 'hbar', 'stacked', 'line', 'area', 'pie', 'doughnut'] }));
    if (e.type === 'table') parts.push(control('Size', 'size', 'number', { min: 6, max: 40 }), control('Header color', 'headerFill', 'color'));
    const reorder = (to) => change(() => { const [item] = slide().elements.splice(selected, 1); selected = to === 'front' ? slide().elements.push(item) - 1 : (slide().elements.unshift(item), 0); });
    parts.push(h('div', { className: 'row' },
      button('To front', () => reorder('front')),
      button('To back', () => reorder('back')),
      button('Duplicate', () => change(() => { slide().elements.push({ ...structuredClone(e), x: clamp(e.x + 0.2, 0, PAGE.w - e.w), y: clamp(e.y + 0.2, 0, PAGE.h - e.h) }); selected = slide().elements.length - 1; })),
      button('Delete', remove)));
    props.replaceChildren(...parts);
  }

  function remove() {
    if (element()) change(() => { slide().elements.splice(selected, 1); selected = -1; });
  }

  function add(e) {
    change(() => { selected = slide().elements.push(e) - 1; });
  }

  const textColor = () => {
    const n = parseInt(slide().background.slice(1), 16);
    return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 < 128 ? '#FFFFFF' : '#232228';
  };
  const newBox = (type, w, height) => ({ type, x: (PAGE.w - w) / 2, y: (PAGE.h - height) / 2, w, h: height, fill: '#DED5D6' });

  const picture = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/gif', hidden: true, onchange: guard(async () => {
    const f = picture.files[0];
    if (!f) return;
    if (f.size > 4 * 1024 * 1024) throw new Error('Use an image under 4 MB');
    const data = String(await readAs(f, 'readAsDataURL'));
    const img = new Image();
    img.src = data;
    await img.decode();
    const w = Math.min(5, (4.5 * img.width) / img.height);
    const height = (w * img.height) / img.width;
    add({ type: 'image', x: (PAGE.w - w) / 2, y: (PAGE.h - height) / 2, w, h: height, data });
    picture.value = '';
  }) });

  /** Slide actions live in one compact menu under the slide list. */
  const menu = h('details', { className: 'menu' });
  function drawMenu() {
    const item = (label, run, disabled) => button(label, () => { menu.open = false; change(run); }, { disabled });
    menu.replaceChildren(h('summary', {}, 'Slide actions'), h('div', {},
      item('Add slide', () => { deck.slides.splice(current + 1, 0, { background: '#FFFFFF', notes: '', elements: [] }); current++; selected = -1; }),
      item('Duplicate slide', () => { deck.slides.splice(current + 1, 0, structuredClone(slide())); current++; selected = -1; }),
      item('Move up', () => move(current - 1), current === 0),
      item('Move down', () => move(current + 1), current === deck.slides.length - 1),
      item('Delete slide', () => { deck.slides.splice(current, 1); current = Math.max(0, current - 1); selected = -1; }, deck.slides.length === 1)));
  }

  function draw() {
    drawStage();
    drawRail();
    drawMenu();
    drawProps();
    undoButton.disabled = !undo.length;
    redoButton.disabled = !redo.length;
  }

  stage.addEventListener('keydown', (ev) => {
    const key = ev.key.toLowerCase();
    if ((ev.ctrlKey || ev.metaKey) && key === 'z') { ev.preventDefault(); return step(ev.shiftKey ? redo : undo, ev.shiftKey ? undo : redo); }
    if ((ev.ctrlKey || ev.metaKey) && key === 'y') { ev.preventDefault(); return step(redo, undo); }
    const e = element();
    if (!e) return;
    if (ev.key === 'Delete' || ev.key === 'Backspace') { ev.preventDefault(); return remove(); }
    const nudge = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key];
    if (nudge) {
      ev.preventDefault();
      const d = ev.shiftKey ? 0.25 : 0.05;
      change(() => { e.x = clamp(e.x + nudge[0] * d, 0, PAGE.w - e.w); e.y = clamp(e.y + nudge[1] * d, 0, PAGE.h - e.h); });
    }
  });

  const root = h('div', { className: 'editor' });
  /** On small screens the side panels open as drawers over the canvas. */
  const drawer = (name) => () => { root.dataset.drawer = root.dataset.drawer === name ? '' : name; };

  const toolbar = h('div', { className: 'toolbar' }, title, saveState, undoButton, redoButton,
    button('+ Text', () => add({ type: 'text', x: 4, y: 3.2, w: 5.3, h: 1, text: 'New text', size: 24, color: textColor(), font: 'Arial', bold: false, italic: false, bullets: false, align: 'left', valign: 'top' })),
    button('+ Box', () => add(newBox('rect', 3, 2))),
    button('+ Circle', () => add(newBox('ellipse', 2, 2))),
    button('+ Icon', () => add({ type: 'icon', name: 'star', x: 6.2, y: 3.3, w: 0.9, h: 0.9, fill: '#A83F52' })),
    button('+ Image', () => picture.click()), picture,
    button('Slides', drawer('slides'), { className: 'drawer-toggle' }),
    button('Properties', drawer('props'), { className: 'drawer-toggle' }),
    button('Download PowerPoint', guard(async () => {
      await save();
      await download(id);
    }), { className: 'primary download' }));

  const zoomBar = h('div', { className: 'zoom-bar' },
    button('−', () => setZoom(zoom - 0.25), { 'aria-label': 'Zoom out' }), zoomLabel,
    button('+', () => setZoom(zoom + 0.25), { 'aria-label': 'Zoom in' }),
    button('Fit to screen', () => setZoom(1)));

  root.append(toolbar, h('div', { className: 'left' }, rail, menu), h('div', { className: 'canvas' }, stage, zoomBar), props);
  view.replaceChildren(root);

  // Pick up changes made by the user's AI while this tab was in the background.
  const onFocus = guard(async () => {
    if (dirty !== savedAt || saving) return;
    const latest = await api('GET', `decks/${id}`);
    if (latest.revision === deck.revision || dirty !== savedAt) return;
    deck = latest;
    current = Math.min(current, deck.slides.length - 1);
    selected = -1;
    undo.length = redo.length = 0;
    title.value = deck.title;
    draw();
    say('Loaded newer changes');
  });
  const onUnload = (ev) => { if (dirty !== savedAt) ev.preventDefault(); };
  window.addEventListener('focus', onFocus);
  window.addEventListener('resize', draw);
  window.addEventListener('beforeunload', onUnload);
  leave = async () => {
    await save().catch(() => {});
    window.removeEventListener('focus', onFocus);
    window.removeEventListener('resize', draw);
    window.removeEventListener('beforeunload', onUnload);
  };
  draw();
}

const route = guard(async () => {
  await leave();
  leave = async () => {};
  say('');
  const [screen, id] = location.hash.slice(1).split('/');
  document.body.dataset.screen = screen || 'home';
  for (const link of document.querySelectorAll('.top nav a')) link.toggleAttribute('data-active', link.getAttribute('href') === `#${screen || 'home'}`);
  const menu = document.querySelector('.connectors');
  menu.open = false;
  menu.toggleAttribute('data-active', screen === 'connect');
  if (screen === 'deck' && id) await editor(id);
  else if (screen === 'decks') await recent();
  else if (screen === 'brand') await brand();
  else if (screen === 'connect') await connectScreen(id);
  else await home();
});

window.addEventListener('hashchange', route);
// Clicking elsewhere closes the Connectors menu.
document.addEventListener('click', (event) => {
  const menu = document.querySelector('.connectors');
  if (menu.open && !menu.contains(event.target)) menu.open = false;
});
route();
