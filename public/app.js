import { h, renderSlide, renderElement, PAGE } from './render.js';
import { ICONS } from './icons.js';

const view = document.getElementById('view');
const status = document.getElementById('status');
let leave = async () => {}; // run before switching screens

function say(message, isError = false) {
  status.textContent = message;
  status.className = isError ? 'error' : '';
}

async function api(method, path, body) {
  const res = await fetch(`/api/${path}`, { method, headers: body ? { 'content-type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({ error: `Server answered ${res.status}` }));
  if (!res.ok) throw Object.assign(new Error(data.error), { status: res.status });
  return data;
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

/* ---------- New deck ---------- */

async function home() {
  const [templates, decks, ai, options_] = await Promise.all([api('GET', 'templates'), api('GET', 'decks'), api('GET', 'ai'), api('GET', 'styles')]);

  let color = options_.palettes[0].id;
  const preview = h('div', { className: 'gallery' });
  const note = h('small', {});
  const groups = [...new Set(options_.styles.map((s) => s.group))];
  const deckStyle = h('select', { onchange: () => look() }, groups.map((g) => h('optgroup', { label: g }, options_.styles.filter((s) => s.group === g).map((s) => option(s.id, s.name)))));
  const brands = templates.filter((t) => t.id.startsWith('custom-'));
  const brandSelect = h('select', { onchange: () => look() }, option('', 'No brand template'), brands.map((t) => option(t.id, t.name)));
  const own = [options_.palettes[0].primary, options_.palettes[0].accent].map((value, i) => h('input', { type: 'color', value: value.toLowerCase(), 'aria-label': i ? 'Accent color' : 'Main color', onchange: () => { color = 'own'; look(); } }));
  const swatches = h('div', { className: 'palette' }, options_.palettes.map((p) => h('button', {
    type: 'button', className: 'swatch', title: p.name, 'data-id': p.id, onclick: () => { color = p.id; brandSelect.value = ''; look(); },
  }, h('span', { style: { background: p.primary } }), h('span', { style: { background: p.accent } }), p.name)));
  /** The current color, style and brand, as the server expects them. */
  const choice = () => ({
    deckStyle: deckStyle.value,
    brandId: brandSelect.value || undefined,
    color: brandSelect.value ? undefined : color === 'own' ? { primary: own[0].value, accent: own[1].value } : color,
  });
  let latest = 0;
  const look = guard(async () => {
    for (const b of swatches.children) b.setAttribute('aria-pressed', String(!brandSelect.value && b.dataset.id === color));
    note.textContent = options_.styles.find((s) => s.id === deckStyle.value).description;
    const mine = ++latest;
    const deck = await api('POST', 'preview', choice());
    if (mine === latest) preview.replaceChildren(...deck.slides.slice(0, 3).map((slide) => renderSlide(slide, 230)));
  });

  const brief = h('textarea', { rows: 3, placeholder: 'e.g. A 10-slide case for opening a second warehouse, for the leadership team' });
  const content = h('textarea', { rows: 8, placeholder: 'Paste notes or a report. "# Title", "## Slide heading", "- bullet" and | tables | work best.' });
  let filename = '';
  const file = h('input', { type: 'file', accept: '.txt,.md,.markdown,.csv,.json,.docx', onchange: guard(async () => {
    const f = file.files[0];
    if (!f) return;
    if (f.size > 5 * 1024 * 1024) throw new Error('Attachments are limited to 5 MB');
    const base64 = String(await readAs(f, 'readAsDataURL')).split(',')[1] ?? '';
    content.value = (await api('POST', 'extract', { filename: f.name, base64 })).text;
    filename = f.name;
    say(`Added ${f.name}`);
  }) });

  const method = h('select', { onchange: () => paint() },
    option('draft', 'Smart design from source material (no AI)'),
    option('agents', 'AI agent team: a designer, writer and critic for every slide'),
    option('local', 'Local AI model on this computer (free)'),
    option('terminal', 'My AI builds it from my terminal (recommended)'),
    option('cli', 'This app runs my AI command-line tool'),
    option('api', 'API key or local model'));
  const count = h('input', { type: 'number', min: 3, max: 40, value: 10 });
  const research = h('input', { type: 'checkbox' });
  const cliTool = h('select', {}, ai.cli.claudeAllowed ? option('claude', `Claude Code${ai.cli.claude ? '' : ' (not found)'}`) : null, option('codex', `Codex${ai.cli.codex ? '' : ' (not found)'}`));
  const acknowledged = h('input', { type: 'checkbox' });
  const apiProvider = h('select', { onchange: () => paint() }, option('anthropic', 'Claude API'), option('openai', 'OpenAI or compatible (incl. local Ollama)'));
  const localModel = h('select', {}, ai.local.models.map((name) => option(name, name)));
  const engine = h('select', { onchange: () => paint() }, option('local', 'Local model (free)'), option('anthropic', 'Claude API'), option('openai', 'OpenAI or compatible'), option('codex', 'Codex command-line tool'));
  const imageModel = h('input', { type: 'text', placeholder: 'leave empty for no pictures' });
  const imageKey = h('input', { type: 'password', autocomplete: 'off' });
  const imageUrl = h('input', { type: 'url', placeholder: 'https://api.openai.com/v1' });
  const apiKey = h('input', { type: 'password', autocomplete: 'off' });
  const model = h('input', { type: 'text' });
  const baseUrl = h('input', { type: 'url', placeholder: 'https://api.openai.com/v1' });
  const options = h('div', { className: 'options' });
  const submit = h('button', { type: 'submit', className: 'primary' }, 'Create deck');

  function paint() {
    const m = method.value;
    const openai = m === 'agents' ? engine.value === 'openai' : apiProvider.value === 'openai';
    model.placeholder = openai ? 'model name (required)' : 'claude-opus-5-5';
    submit.hidden = m === 'terminal';
    const shared = [field('Number of slides', count), h('label', { className: 'check' }, research, 'Research the topic on the web')];
    options.replaceChildren(...(m === 'draft' ? [h('p', {}, 'Builds charts and exhibits from your material and calculates findings from the supplied figures. Runs locally.')]
      : m === 'agents' ? [
        h('p', {}, 'Each slide gets its own agents, then a fact check. This makes several AI calls per slide, so paid services cost more.'),
        field('Powered by', engine),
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
      : m === 'terminal' ? [
        h('p', {}, 'Run "npm run connect" in the project folder for ready-made commands, then ask your AI: "Research X and create a deck in Vizz." It appears under Recent decks.'),
        h('p', {}, 'Claude Code:'), h('pre', {}, 'claude mcp add vizz -- node "$PWD/bin/mcp.js"'),
        h('p', {}, 'Codex:'), h('pre', {}, 'codex mcp add vizz -- node "$PWD/bin/mcp.js"'),
      ] : m === 'cli' ? [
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
        deck = await api('POST', 'decks', { text: content.value.trim() ? content.value : brief.value, filename, ...choice() });
      } else if (method.value === 'agents') {
        say('The agent team is working through your slides. This can take several minutes…');
        const chosen = engine.value;
        deck = await api('POST', 'generate', {
          connection: 'agents', engine: chosen, ...choice(), brief: brief.value, content: content.value, acknowledged: acknowledged.checked,
          apiKey: apiKey.value, model: chosen === 'local' ? localModel.value : model.value.trim(),
          baseUrl: chosen === 'openai' ? baseUrl.value.trim() : undefined,
          images: imageModel.value.trim() ? { model: imageModel.value.trim(), apiKey: imageKey.value, baseUrl: imageUrl.value.trim() } : undefined,
        });
        const rejected = (deck.report ?? []).filter((r) => /rejected|no picture|no answer/.test(r.note));
        if (rejected.length) alert(`The deck is ready. ${rejected.length} agent suggestions were not used:\n\n${rejected.slice(0, 8).map((r) => `Slide ${r.slide}, ${r.agent}: ${r.note}`).join('\n')}`);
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
  h('h1', {}, 'Create a presentation'),
  h('p', {}, 'Turn source material into an editable PowerPoint with charts, findings, and source notes.'),
  h('h2', {}, 'Presentation style'), field('Style', deckStyle), note,
  h('h2', {}, 'Palette'), swatches,
  h('div', { className: 'row' }, h('span', {}, 'Your own colors:'), own),
  brands.length ? field('Or use your brand template', brandSelect) : null,
  preview,
  h('h2', {}, 'Source material'),
  field('What is this deck for?', brief), field('Your content', content), field('Or attach a file', file, '.txt, .md, .csv, .json or .docx, up to 5 MB'),
  h('h2', {}, 'Build method'), field('Method', method), options, submit);

  const recent = h('aside', {}, h('h2', {}, 'Recent decks'),
    decks.length ? h('ul', { className: 'decks' }, decks.map((d) => h('li', {},
      h('a', { href: `#deck/${d.id}` }, d.title), h('small', {}, `${d.slides} slides`),
      h('button', { type: 'button', onclick: guard(async () => {
        if (!confirm(`Delete "${d.title}"? This cannot be undone.`)) return;
        await api('DELETE', `decks/${d.id}`);
        await route();
      }) }, 'Delete'))))
      : h('p', {}, 'No decks yet.'),
    h('button', { type: 'button', onclick: () => route() }, 'Refresh'));

  view.replaceChildren(h('div', { className: 'home' }, form, recent));
  paint();
  await look();
}

/* ---------- Connect your AI ---------- */

async function connectScreen() {
  view.replaceChildren(h('div', { className: 'connect' }, h('p', {}, 'Checking your AI tools…')));
  const state = await api('GET', 'connect');
  const card = (tool, title, signIn) => {
    const { installed, connected } = state[tool];
    const button = h('button', { type: 'button', className: 'primary', disabled: !installed || connected, onclick: guard(async () => {
      button.disabled = true;
      await api('POST', 'connect', { tool });
      await connectScreen();
      say(`${title} is connected`);
    }) }, connected ? 'Connected' : 'Connect');
    return h('section', { className: 'tool' }, h('h2', {}, title),
      h('p', {}, !installed ? 'Not installed on this computer.' : connected ? 'Connected. Ask it: "Design a board deck in Vizz from this content."' : 'Installed. Click Connect to let it build decks here.'),
      h('ol', {}, h('li', {}, 'Click Connect. This adds Vizz to the tool\'s MCP settings.'), h('li', {}, signIn), h('li', {}, 'Ask it for a deck. It appears under Recent decks.')),
      button);
  };
  view.replaceChildren(h('div', { className: 'connect' },
    h('h1', {}, 'Use your own AI plan'),
    h('p', {}, 'You sign in inside the official tool, so your subscription is used there. Vizz never asks for, sees or stores your sign-in.'),
    card('claude', 'Claude Code (Claude subscription)', 'In a terminal run "claude", then type /login and sign in with your Claude account.'),
    card('codex', 'Codex (ChatGPT plan)', 'In a terminal run "codex login" and sign in with your ChatGPT account.'),
    h('section', { className: 'tool' }, h('h2', {}, 'API key or local model'),
      h('p', {}, 'On the New deck screen choose "API key or local model", or "AI agent team".'),
      h('a', { href: '#home' }, 'Go to New deck')),
    h('p', { className: 'hint' }, 'Why is there no "Sign in with Claude" button here? Anthropic does not permit other apps to offer Claude.ai sign-in or to send requests through a Claude plan.')));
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
  const fonts = ['Calibri', 'Arial', 'Georgia', 'Times New Roman', 'Verdana', 'Trebuchet MS', 'Segoe UI'];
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
      preview.replaceChildren(...deck.slides.map((s) => renderSlide(s, 480)));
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
  h('h2', {}, 'Make your brand template'),
  field('Name', name), field('Layout style', style),
  h('div', { className: 'swatches' }, Object.entries(colors).map(([k, input]) => field(labels[k], input))),
  field('Heading font', headingFont), field('Body font', bodyFont), field('Footer text', footer), field('Logo', file, 'PNG or JPG under 1 MB'),
  h('button', { type: 'submit', className: 'primary' }, 'Save template'));

  view.replaceChildren(h('div', { className: 'brand' }, form,
    h('div', {}, h('h2', {}, 'Preview'), preview,
      h('h2', {}, 'Your templates'),
      mine.length ? h('ul', { className: 'decks' }, mine.map((t) => h('li', {}, h('span', {}, t.name),
        h('button', { type: 'button', onclick: () => load(t) }, 'Edit'),
        h('button', { type: 'button', onclick: guard(async () => {
          if (!confirm(`Delete template "${t.name}"? Existing decks keep their look.`)) return;
          await api('DELETE', `templates/${t.id}`);
          await brand();
        }) }, 'Delete'))))
        : h('p', {}, 'None yet.'))));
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

  const rail = h('ol', { className: 'rail' });
  const stage = h('div', { className: 'stage', tabIndex: 0 });
  const props = h('aside', { className: 'props' });
  const title = h('input', { type: 'text', className: 'title', value: deck.title, 'aria-label': 'Deck title', onchange: () => change(() => { deck.title = title.value; }) });
  const undoButton = h('button', { type: 'button', onclick: () => step(undo, redo) }, 'Undo');
  const redoButton = h('button', { type: 'button', onclick: () => step(redo, undo) }, 'Redo');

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
        if (savedAt === dirty) say('Saved');
      } catch (e) {
        say(e.status === 409 ? 'Changed elsewhere (by your AI or another tab). Reload the page to get the latest.' : `Not saved: ${e.message}`, true);
        throw e;
      }
    })();
    try { await saving; } finally { saving = null; }
  }

  function touched() {
    dirty++;
    say('Saving…');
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

  function drawStage() {
    scale = Math.max(30, Math.min((stage.clientWidth - 32) / PAGE.w, (stage.clientHeight - 32) / PAGE.h));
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

  const slideAction = (label, run, disabled) => h('button', { type: 'button', disabled, onclick: () => change(run) }, label);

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
      return field('Cells (one row per line, split with |)', area);
    }
    const area = h('textarea', { rows: 8, value: toLines([['', ...e.categories], ...e.series.map((s) => [s.name, ...s.values])]), onchange: () => {
      const [head, ...rows] = fromLines(area.value);
      const categories = head?.slice(1) ?? [];
      const series = rows.map((r) => ({ name: r[0], values: categories.map((_, k) => Number(String(r[k + 1] ?? '').replace(/,/g, ''))) }));
      if (!categories.length || !series.length || series.some((s) => s.values.some((v) => !Number.isFinite(v)))) return say('Chart data needs a header row of categories, then numbers.', true);
      change(() => Object.assign(e, { categories, series }));
    } });
    return field('Data (first row: categories; then name | numbers)', area);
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
    if (e.type === 'text') {
      parts.push(control('Size', 'size', 'number', { min: 6, max: 120 }), control('Color', 'color', 'color'), control('Font', 'font', 'text'),
        control('Bold', 'bold', 'checkbox'), control('Italic', 'italic', 'checkbox'), control('Bullets', 'bullets', 'checkbox'),
        control('Align', 'align', 'select', { choices: ['left', 'center', 'right'] }), control('Vertical', 'valign', 'select', { choices: ['top', 'middle', 'bottom'] }),
        h('button', { type: 'button', onclick: () => editText(selected) }, 'Edit text'));
    }
    if (e.type === 'icon') parts.push(control('Icon', 'name', 'select', { choices: Object.keys(ICONS) }));
    if ('fill' in e) parts.push(control('Fill', 'fill', 'color'));
    if (e.type === 'chart') parts.push(control('Chart type', 'chartType', 'select', { choices: ['bar', 'hbar', 'stacked', 'line', 'area', 'pie', 'doughnut'] }), dataEditor(e));
    if (e.type === 'table') parts.push(control('Size', 'size', 'number', { min: 6, max: 40 }), control('Header color', 'headerFill', 'color'), dataEditor(e));
    const reorder = (to) => change(() => { const [item] = slide().elements.splice(selected, 1); selected = to === 'front' ? slide().elements.push(item) - 1 : (slide().elements.unshift(item), 0); });
    parts.push(h('div', { className: 'row' },
      h('button', { type: 'button', onclick: () => reorder('front') }, 'To front'),
      h('button', { type: 'button', onclick: () => reorder('back') }, 'To back'),
      h('button', { type: 'button', onclick: () => change(() => { slide().elements.push({ ...structuredClone(e), x: clamp(e.x + 0.2, 0, PAGE.w - e.w), y: clamp(e.y + 0.2, 0, PAGE.h - e.h) }); selected = slide().elements.length - 1; }) }, 'Duplicate'),
      h('button', { type: 'button', onclick: remove }, 'Delete')));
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
    return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 < 128 ? '#FFFFFF' : '#111111';
  };
  const newBox = (type, w, h_) => ({ type, x: (PAGE.w - w) / 2, y: (PAGE.h - h_) / 2, w, h: h_, fill: '#C9D6EA' });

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

  const railActions = h('div', { className: 'row' });
  function drawRailActions() {
    railActions.replaceChildren(
      slideAction('Add', () => { deck.slides.splice(current + 1, 0, { background: '#FFFFFF', notes: '', elements: [] }); current++; selected = -1; }),
      slideAction('Copy', () => { deck.slides.splice(current + 1, 0, structuredClone(slide())); current++; selected = -1; }),
      slideAction('Up', () => move(current - 1), current === 0),
      slideAction('Down', () => move(current + 1), current === deck.slides.length - 1),
      slideAction('Delete', () => { deck.slides.splice(current, 1); current = Math.max(0, current - 1); selected = -1; }, deck.slides.length === 1));
  }

  function draw() {
    drawStage();
    drawRail();
    drawRailActions();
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

  const toolbar = h('div', { className: 'toolbar' }, title, undoButton, redoButton,
    h('button', { type: 'button', onclick: () => add({ type: 'text', x: 4, y: 3.2, w: 5.3, h: 1, text: 'New text', size: 24, color: textColor(), font: 'Calibri', bold: false, italic: false, bullets: false, align: 'left', valign: 'top' }) }, '+ Text'),
    h('button', { type: 'button', onclick: () => add(newBox('rect', 3, 2)) }, '+ Box'),
    h('button', { type: 'button', onclick: () => add(newBox('ellipse', 2, 2)) }, '+ Circle'),
    h('button', { type: 'button', onclick: () => add({ type: 'icon', name: 'star', x: 6.2, y: 3.3, w: 0.9, h: 0.9, fill: '#2457D6' }) }, '+ Icon'),
    h('button', { type: 'button', onclick: () => picture.click() }, '+ Image'), picture,
    h('button', { type: 'button', className: 'primary', onclick: guard(async () => {
      await save();
      location.assign(`/api/decks/${id}/pptx`);
    }) }, 'Download PowerPoint'));

  view.replaceChildren(h('div', { className: 'editor' }, toolbar, h('div', { className: 'left' }, rail, railActions), stage, props));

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
  if (screen === 'deck' && id) await editor(id);
  else if (screen === 'brand') await brand();
  else if (screen === 'connect') await connectScreen();
  else await home();
});

window.addEventListener('hashchange', route);
route();
