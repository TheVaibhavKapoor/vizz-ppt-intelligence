// The design engine: reads the user's content and picks a graphic for each part.
// It only rearranges the user's words and figures, and computes simple facts from them.
import { toCard } from './upgrade.js';
import { parseNumber, parseCell } from './numbers.js';

export { parseNumber, parseCell };

const MAX_SLIDES = 60;

function parseCsv(text) {
  const rows = [[]];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (text[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { rows.at(-1).push(cell); cell = ''; }
    else if (ch === '\n') { rows.at(-1).push(cell); cell = ''; rows.push([]); }
    else if (ch !== '\r') cell += ch;
  }
  rows.at(-1).push(cell);
  return rows.filter((r) => r.some((c) => c.trim()));
}

const plain = (s) => s.replace(/\*\*|__|`/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').trim();
const sentences = (s) => s.split(/(?<=[.!?])\s+/).map((x) => x.trim()).filter(Boolean);
const BULLET = /^(?:([-*•▪◦])|(\d+)[.)])\s+(.*)/;
/** Rows copied from a spreadsheet or a chat are separated by tabs; Markdown rows by pipes. */
const isRow = (line) => line.startsWith('|') || /[^\t]\t+[^\t]/.test(line);
const cellsOf = (line) => (line.startsWith('|') ? line.replace(/^\||\|$/g, '').split('|') : line.split('\t')).map(plain);

/** A short line with no closing punctuation, followed by more content, reads as a heading. */
function looksLikeHeading(line, next, previousBlank) {
  if (!next || line.length > 90 || BULLET.test(line) || isRow(line)) return false;
  // A line sitting on top of a table names it.
  if (isRow(next) && !/[.!?;,]$/.test(line)) return true;
  if (line.length > 70) return false;
  // A short line sitting on top of a list names it.
  if (BULLET.test(next) && !/[.!?;,]$/.test(line) && !/:\s/.test(line) && line.split(/\s+/).length <= 8) return true;
  if (/:$/.test(line)) return true;
  return previousBlank && !/[.!?;,]$/.test(line) && !/:\s/.test(line) && line.split(/\s+/).length <= 8;
}

/** Splits content into sections of {heading, items, rows}. */
export function parseSections(text, title = '') {
  const lines = text.split(/\r?\n/).map((l) => l.trim());
  const markdown = lines.some((l) => /^#{1,6}\s/.test(l));
  let deckTitle = title;
  const sections = [];
  let current = null;
  let blank = true;
  const open = (heading) => { current = { heading, items: [], rows: [] }; sections.push(current); };
  lines.forEach((line, i) => {
    if (!line) { blank = true; return; }
    const wasBlank = blank;
    blank = false;
    const h = line.match(/^(#{1,6})\s+(.*)/);
    if (h) {
      if (h[1] === '#' && !deckTitle) deckTitle = plain(h[2]);
      else open(plain(h[2]));
      return;
    }
    const next = lines.slice(i + 1).find(Boolean);
    if (!markdown && !/^Sources?:\s/i.test(line) && looksLikeHeading(line, next, wasBlank)) return open(plain(line.replace(/:$/, '')));
    if (!current) open('');
    const source = line.match(/^Sources?:\s+(.+)/i);
    if (source) {
      current.source = [current.source, plain(source[1])].filter(Boolean).join(' / ');
      return;
    }
    if (isRow(line)) {
      const cells = cellsOf(line);
      if (!cells.every((c) => /^:?-+:?$/.test(c))) current.rows.push(cells);
      return;
    }
    const bullet = line.match(BULLET);
    if (bullet) current.items.push({ text: plain(bullet[3]), listed: true, ordered: !!bullet[2] });
    else if (/^[A-Z][^:.!?]{1,40}:\s+\S/.test(line) && line.length <= 220) current.items.push({ text: plain(line), listed: false });
    else current.items.push(...sentences(plain(line)).map((t) => ({ text: t, listed: false })));
  });
  return { title: deckTitle, sections };
}

const TIME = /^(Y\d{1,2}|(?:19|20)\d{2}|FY\s?'?\d{2,4}|Q[1-4](?:\s?'?\d{2,4})?|H[12](?:\s?\d{2,4})?|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?(?:\s?'?\d{2,4})?|(?:Phase|Week|Month|Year|Day|Stage)\s?\d+)$/i;
const fmt = (n) => Number(n.toFixed(2)).toLocaleString('en-US');
const withUnit = (n, p) => `${p.prefix}${fmt(n)}${p.suffix === '%' || p.suffix === 'x' || !p.suffix ? p.suffix : ` ${p.suffix}`}`;
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** A headline worked out from the figures themselves. */
function insight(categories, series, unit) {
  const { name, values } = series;
  if (values.length < 2) return '';
  if (isTime(categories)) {
    const [first, last] = [values[0], values.at(-1)];
    // Percentages and negative figures are quoted, not turned into a percent change.
    if (last !== first && (unit.suffix === '%' || first <= 0 || last < 0)) {
      return `${name} went from ${withUnit(first, unit)} in ${label(categories[0])} to ${withUnit(last, unit)} in ${label(categories.at(-1))}`;
    }
    if (last !== first) {
      const change = Math.round(((last - first) / first) * 100);
      return `${name} ${change >= 0 ? 'rose' : 'fell'} ${Math.abs(change)}% from ${categories[0]} to ${categories.at(-1)}`;
    }
  }
  const top = values.indexOf(Math.max(...values));
  return `${categories[top]} is highest on ${name} at ${withUnit(values[top], unit)}`;
}

/** Short units are written on the chart labels themselves. */
const chartUnit = (unit) => (unit.suffix === '%' || unit.suffix === 'x' ? { unit: unit.suffix } : {});

function chartFor(heading, categories, series, unit) {
  const time = isTime(categories);
  const total = series[0].values.reduce((a, b) => a + b, 0);
  let chartType = 'bar';
  if (series.length === 1 && unit.suffix === '%' && total >= 95 && total <= 105 && categories.length <= 6) chartType = 'doughnut';
  else if (time) chartType = categories.length >= 5 ? (series.length === 1 ? 'area' : 'line') : 'bar';
  else if (categories.length > 5 || categories.some((c) => c.length > 14)) chartType = 'hbar';
  else if (series.length > 2) chartType = 'stacked';
  const takeaway = chartType === 'doughnut'
    ? `${categories[series[0].values.indexOf(Math.max(...series[0].values))]} is the largest share at ${fmt(Math.max(...series[0].values))}%`
    : insight(categories, series[0], unit);
  const unitLabel = [unit.prefix, unit.suffix].filter(Boolean).join(' ');
  return { type: 'chart', title: heading, chartType, categories, ...chartUnit(unit), series: unitLabel && series.length === 1 ? [{ ...series[0], name: `${series[0].name} (${unitLabel})` }] : series, takeaway };
}

const label = (cell) => cell.split(':')[0].trim();
const isTime = (categories) => categories.every((c) => TIME.test(label(c)));
const signed = (cell) => cell.replace(/\s*\(.*\)\s*/, '').trim();
const average = (values) => values.reduce((a, b) => a + b, 0) / values.length;

function beforeAfter(heading, categories, before, after, unit = { prefix: '', suffix: '%' }) {
  const higher = after.filter((v, i) => v > before[i]).length;
  return {
    type: 'chart', title: heading, chartType: categories.length > 5 ? 'hbar' : 'bar', categories, ...chartUnit(unit),
    series: [{ name: 'Before', values: before }, { name: 'After', values: after }],
    takeaway: after.length <= 3
      ? categories.map((c, i) => `${c}: ${withUnit(before[i], unit)} to ${withUnit(after[i], unit)}`).join('; ')
      : `${higher} of ${after.length} are higher than before`,
  };
}

/** A few named options measured several ways: metric tiles beside a comparison chart. */
function scorecard(heading, names, cols, rows) {
  const metrics = cols.slice(0, 2).flatMap((col) => names.map((name, i) => ({ value: signed(rows[i][col.index]), label: `${name}: ${col.name}` }))).slice(0, 4);
  const [first] = cols;
  const order = first.values.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]);
  const [best, next] = order;
  return {
    type: 'dashboard', title: heading, metrics, chartType: 'bar', categories: cols.map((c) => c.name), ...chartUnit(first.unit),
    series: names.slice(0, 6).map((name, i) => ({ name, values: cols.map((c) => c.values[i]) })),
    takeaway: `${names[best[1]]} leads on ${first.name}: ${withUnit(best[0], first.unit)} against ${withUnit(next[0], first.unit)} for ${names[next[1]]}`,
  };
}

/** Several measures over the same rows: highs, lows and averages beside the chart. */
function dashboard(heading, categories, cols) {
  const unit = cols[0].unit;
  const short = categories.map(label);
  const all = cols.flatMap((col) => col.values.map((v, i) => ({ v, i, name: col.name })));
  const best = all.reduce((a, b) => (b.v > a.v ? b : a));
  const worst = all.reduce((a, b) => (b.v < a.v ? b : a));
  const base = chartFor(heading, categories, cols.map(({ name, values }) => ({ name, values })), unit);
  return {
    type: 'dashboard', title: heading,
    metrics: [
      { value: withUnit(best.v, unit), label: `Highest: ${best.name}, ${short[best.i]}` },
      { value: withUnit(worst.v, unit), label: `Lowest: ${worst.name}, ${short[worst.i]}` },
      ...cols.slice(0, 2).map((col) => ({ value: withUnit(average(col.values), unit), label: `Average (computed), ${col.name}` })),
    ],
    chartType: base.chartType === 'area' || base.chartType === 'doughnut' ? 'bar' : base.chartType,
    ...chartUnit(unit), categories: short, series: base.series.length === cols.length ? cols.map(({ name, values }) => ({ name, values })) : base.series,
    takeaway: insight(short, cols[0], unit),
  };
}

/** Graphics for the figures in a table, followed by the table when it holds more than them. */
function tableSlides(heading, rows) {
  const [head, ...body] = rows;
  const columns = head.map((name, index) => {
    const cells = body.map((r) => parseCell(r[index] ?? ''));
    const numeric = index > 0 && body.length > 1 && cells.every(Boolean) && cells.every((c) => c.prefix === cells[0].prefix && c.suffix === cells[0].suffix);
    return numeric ? { index, name, values: cells.map((c) => c.value), was: cells.every((c) => c.was !== null) ? cells.map((c) => c.was) : null, unit: cells[0] } : null;
  });
  const numeric = columns.filter(Boolean);
  const out = [];
  const charted = numeric.length > 0 && body.length <= 24;
  if (charted) {
    const categories = body.map((r) => r[0]);
    for (const col of numeric.filter((c) => c.was)) out.push(beforeAfter(`${heading}: before and after`, categories.map(label), col.was, col.values, col.unit));
    const groups = new Map();
    for (const col of numeric.filter((c) => !c.was)) {
      const key = `${col.unit.prefix}|${col.unit.suffix}`;
      groups.set(key, [...(groups.get(key) ?? []), col]);
    }
    for (const cols of [...groups.values()].slice(0, 3)) {
      const title = groups.size > 1 ? `${heading}: ${cols.map((c) => c.name).join(', ')}` : heading;
      if (cols.length >= 2 && body.length <= 4 && !isTime(categories)) out.push(scorecard(title, categories, cols.slice(0, 5), body));
      else if (cols.length >= 2 && body.length >= 3) out.push(dashboard(title, categories, cols.slice(0, 6)));
      else out.push(chartFor(title, categories, cols.slice(0, 6).map(({ name, values }) => ({ name, values })), cols[0].unit));
    }
    // A column such as "Before (Return / Growth)" holds earlier values of other columns.
    head.forEach((name, index) => {
      const parts = name.match(/\(([^()]*\/[^()]*)\)/)?.[1].split('/').map((p) => p.trim().toLowerCase());
      if (!parts) return;
      const earlier = body.map((r) => (r[index] ?? '').split(' / ').map((v) => parseNumber(v)));
      if (!earlier.every((e) => e.length === parts.length && e.every(Boolean))) return;
      for (const col of numeric.slice(0, 3)) {
        const k = parts.indexOf(col.name.toLowerCase());
        if (k !== -1) out.push(beforeAfter(`${heading}: ${col.name} before and after`, categories.map(label), earlier.map((e) => e[k].value), col.values, col.unit));
      }
    });
  }
  // Keep the table when the chart cannot show everything, such as "about 1%".
  if (!charted || head.length > 2 || body.some((r) => /^(about|approx|around|nearly|~)/i.test(r[1] ?? ''))) {
    for (let k = 0; k < Math.max(1, body.length) && k < 60; k += 8) {
      out.push({ type: 'table', title: `${heading}: detail${k ? ' (cont.)' : ''}`, rows: [head, ...body.slice(k, k + 8)] });
    }
  }
  return out;
}

/** "North from 5% to 9%" said about two or more things becomes a before and after chart. */
function shiftChart(heading, texts) {
  const re = /\b([A-Z][A-Za-z0-9]*)\s+(?:rose |fell |went |moved )?from\s+([+-]?\d+(?:\.\d+)?)%\s+to\s+([+-]?\d+(?:\.\d+)?)%/g;
  for (let i = 0; i < texts.length; i++) {
    const found = [...texts[i].matchAll(re)];
    if (found.length < 2) continue;
    const chart = beforeAfter(heading, found.map((f) => f[1]), found.map((f) => Number(f[2])), found.map((f) => Number(f[3])));
    return { chart: { ...chart, takeaway: texts[i] }, rest: texts.filter((_, k) => k !== i) };
  }
  return null;
}

const chunk = (list, size) => {
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  // Avoid a final slide with a single item.
  if (out.length > 1 && out.at(-1).length === 1) out.at(-1).unshift(out.at(-2).pop());
  return out;
};
const paged = (heading, list, size, make) => chunk(list, size).map((part, i) => ({ ...make(part), title: i ? `${heading} (cont.)` : heading }));

const cardSlides = (heading, texts) => (texts.length === 1
  ? [{ type: 'cards', title: heading, items: [toCard(texts[0])] }]
  : paged(heading, texts, 6, (part) => ({ type: 'cards', items: part.map(toCard) })));

/** Figures mentioned inside ordinary sentences become metric tiles. */
function findMetrics(texts) {
  const re = /(?:₹|\$|€|£|Rs\.?\s?)?\d[\d,]*(?:\.\d+)?\s?(?:%|x\b|crore\b|lakhs?\b|Cr\b|million\b|billion\b|bn\b|mn\b|[KMB]\b)?/g;
  const metrics = [];
  const used = new Set();
  texts.forEach((text, i) => {
    for (const m of text.matchAll(re)) {
      const value = m[0].trim().replace(/,$/, '');
      const bare = /^\d+$/.test(value);
      // Small bare counts and years are usually not headline figures.
      if (bare && (value.length < 3 || /^(19|20)\d\d$/.test(value))) continue;
      if (metrics.length < 4 && !used.has(i)) {
        metrics.push({ value, label: text.replace(/[.!?]$/, '').slice(0, 120) });
        used.add(i);
      }
    }
  });
  return { metrics, rest: texts.filter((_, i) => !used.has(i)) };
}

function listSlides(heading, items) {
  const texts = items.map((i) => i.text);
  const name = heading.toLowerCase();
  const pairs = texts.map((t) => {
    const m = t.match(/^(.{1,60}?)\s*(?::|–|—|\s-\s)\s*(.+)$/);
    return m ? { label: m[1].trim(), rest: m[2].trim(), number: parseNumber(m[2].replace(/[.;]$/, '')) } : null;
  });
  const labelled = pairs.every(Boolean);
  const numbers = labelled && pairs.every((p) => p.number);
  const listed = items.every((i) => i.listed);
  const asTitled = () => texts.map(toCard).map((c) => (c.title ? c : { title: c.detail, detail: '' }));
  const shift = !listed && shiftChart(heading, texts);
  if (shift) return [shift.chart, ...(shift.rest.length ? cardSlides(`${heading}: in short`, shift.rest) : [])];

  if (numbers && texts.length >= 2) {
    const values = pairs.map((p) => p.number.value);
    const labels = pairs.map((p) => p.label);
    const unit = pairs[0].number;
    const sameUnit = pairs.every((p) => p.number.prefix === unit.prefix && p.number.suffix === unit.suffix);
    if (/funnel|pipeline|conversion/.test(name) && texts.length <= 6) {
      return [{ type: 'funnel', title: heading, stages: pairs.map((p) => ({ label: p.label, value: p.rest.replace(/[.;]$/, '') })) }];
    }
    if (sameUnit && /bridge|waterfall|walk/.test(name) && texts.length <= 10) {
      return [{ type: 'waterfall', title: heading, unit: unit.suffix, items: pairs.map((p) => ({ label: p.label, value: p.number.value })) }];
    }
    if (sameUnit && unit.suffix === '%' && values.every((v) => v >= 0 && v <= 100)) {
      const total = values.reduce((a, b) => a + b, 0);
      if (total >= 95 && total <= 105) return [chartFor(heading, labels, [{ name: 'Share', values }], unit)];
      if (texts.length <= 4) return [{ type: 'rings', title: heading, metrics: pairs.map((p) => ({ value: p.number.value, label: p.label })) }];
    }
    if (sameUnit && texts.length <= 24) return [chartFor(heading, labels, [{ name: 'Value', values }], unit)];
    return paged(heading, pairs, 4, (part) => ({ type: 'kpi', metrics: part.map((p) => ({ value: p.rest.replace(/[.;]$/, ''), label: p.label })) }));
  }
  if (listed && labelled && texts.length >= 2 && pairs.every((p) => TIME.test(p.label))) {
    return paged(heading, pairs, 8, (part) => ({ type: 'timeline', events: part.map((p) => ({ label: p.label, detail: p.rest })) }));
  }
  if (/flywheel|cycle|loop/.test(name) && texts.length >= 3 && texts.length <= 6) return [{ type: 'cycle', title: heading, steps: asTitled() }];
  if (/pyramid|hierarchy/.test(name) && texts.length >= 2 && texts.length <= 5) return [{ type: 'pyramid', title: heading, levels: asTitled() }];
  if (/funnel/.test(name) && texts.length >= 2 && texts.length <= 6) return [{ type: 'funnel', title: heading, stages: texts.map((t) => ({ label: t, value: '' })) }];
  const ordered = items.every((i) => i.ordered);
  if (listed && (ordered || /process|steps|roadmap|rollout|approach|next|plan|journey|timeline/.test(name)) && texts.length >= 2) {
    return paged(heading, texts, 5, (part) => ({ type: 'process', steps: part.map((t) => {
      const card = toCard(t);
      return card.title ? card : { title: card.detail, detail: '' };
    }) })).filter((s) => s.steps.length >= 2);
  }
  if (!listed && !labelled) {
    const { metrics, rest } = findMetrics(texts);
    if (metrics.length >= 2) {
      if (rest.length === 1) return [{ type: 'kpi', title: heading, metrics, takeaway: rest[0] }];
      return [{ type: 'kpi', title: heading, metrics }, ...(rest.length ? cardSlides(`${heading}: what it means`, rest) : [])];
    }
  }
  return cardSlides(heading, texts);
}

const SWOT = ['strengths', 'weaknesses', 'opportunities', 'threats'];
const VERSUS = [['pros', 'cons'], ['before', 'after'], ['benefits', 'risks'], ['advantages', 'disadvantages'], ['current state', 'future state'], ['problem', 'solution']];

/** Turns neighbouring sections that belong together into one comparison graphic. */
function combined(sections, i) {
  const at = (k) => sections[i + k]?.heading.toLowerCase();
  const short = (s) => s.items.slice(0, 5).map((x) => x.text);
  if (SWOT.every((name, k) => at(k) === name)) {
    return { used: 4, slide: { type: 'matrix', title: 'SWOT analysis', quadrants: SWOT.map((name, k) => ({ heading: cap(name), detail: short(sections[i + k]).map((t) => `• ${t}`).join('\n') })) } };
  }
  const pair = VERSUS.find(([a, b]) => at(0) === a && at(1) === b);
  if (pair) {
    return { used: 2, slide: { type: 'columns', title: `${cap(pair[0])} and ${pair[1]}`, columns: pair.map((name, k) => ({ heading: cap(name), bullets: sections[i + k].items.slice(0, 6).map((x) => x.text) })) } };
  }
  return null;
}

function design(sections) {
  const slides = [];
  for (let i = 0; i < sections.length; i++) {
    const together = combined(sections, i);
    if (together) {
      const source = [...new Set(sections.slice(i, i + together.used).map((s) => s.source).filter(Boolean))].join(' / ');
      slides.push(source ? { ...together.slide, source } : together.slide);
      i += together.used - 1;
      continue;
    }
    const s = sections[i];
    const heading = s.heading || 'Overview';
    const made = [];
    if (s.rows.length) made.push(...tableSlides(heading, s.rows));
    const graphic = made.find((x) => x.type === 'chart' || x.type === 'dashboard');
    if (graphic && s.items.length === 1) graphic.takeaway = s.items[0].text;
    else if (s.items.length) made.push(...listSlides(heading, s.items));
    if (!made.length) made.push({ type: 'section', title: heading });
    slides.push(...made.map((slide) => s.source ? { ...slide, source: s.source } : slide));
  }
  return slides;
}

/** One line per section, drawn from its computed takeaway, first figure or first point. */
function headline(slide) {
  if (slide.takeaway) return slide.takeaway;
  if (slide.type === 'kpi') return slide.metrics[0].label;

  if (slide.type === 'cards') return slide.items[0].detail || slide.items[0].title;
  if (slide.type === 'process') return `${slide.steps.length} steps, starting with ${slide.steps[0].title}`;
  if (slide.type === 'timeline') return `${slide.events[0].label} to ${slide.events.at(-1).label}`;
  return '';
}

/** Builds a board-style slide description from the user's own content, without any AI. */
export function outlineFromText(text, { filename = '', title = '' } = {}) {
  if (!text.trim()) throw new Error('Add some text first');
  const base = filename.replace(/\.[^.]+$/, '');
  let deckTitle;
  let subtitle = '';
  let content;
  if (/\.csv$/i.test(filename)) {
    deckTitle = title || base || 'Data';
    content = tableSlides(deckTitle, parseCsv(text));
  } else {
    const parsed = parseSections(text, title);
    let { sections } = parsed;
    deckTitle = parsed.title;
    // A lone first line used as a title has no content of its own.
    if (!deckTitle && sections.length > 1 && !sections[0].items.length && !sections[0].rows.length) deckTitle = sections.shift().heading;
    // Loose sentences before the first heading are an introduction.
    const intro = sections[0];
    if (intro && !intro.heading && sections.length > 1 && !intro.rows.length && intro.items.every((x) => !x.listed)) {
      subtitle = intro.items.map((x) => x.text).join(' ').slice(0, 280);
      sections = sections.slice(1);
    }
    deckTitle ||= sections.find((s) => s.heading)?.heading || base || 'Board presentation';
    content = design(sections);
  }

  const front = [{ type: 'title', title: deckTitle, subtitle }];
  const topics = [...new Set(content.map((s) => s.title.replace(/(?:: (?:detail|in short|what it means|before and after))?(?: \(cont\.\))?$|: [^:]* before and after$/, '')))];
  if (topics.length >= 4) {
    const seen = new Set();
    const summary = [];
    for (const s of content) {
      const topic = s.title.replace(/(?:: (?:detail|in short|what it means|before and after))?(?: \(cont\.\))?$|: [^:]* before and after$/, '');
      const line = headline(s);
      if (!seen.has(topic) && line && summary.length < 6) {
        summary.push({ title: topic, detail: line.slice(0, 200) });
        seen.add(topic);
      }
    }
    if (summary.length >= 2) front.push({ type: 'cards', title: 'Executive summary', items: summary });
    const names = topics.length > 8 ? [...topics.slice(0, 7), 'Further topics'] : topics;
    front.push({ type: 'agenda', title: 'Agenda', items: names });
  }
  const room = MAX_SLIDES - front.length - 1;
  return {
    title: deckTitle,
    slides: [...front, ...content.slice(0, room), { type: 'closing', title: 'Discussion and next steps', subtitle: deckTitle }],
  };
}
