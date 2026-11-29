// Combines the figures of one topic into dense exhibit pages, the way consulting decks
// work: a few small exhibits side by side with the insights next to them.
import { numericColumns, seriesInsights, shiftInsights, tableInsights } from './insights.js';

const DATA = new Set(['chart', 'dashboard', 'table']);
const average = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;

function continuationHeadline(panels) {
  for (const panel of panels) {
    if (panel.kind === 'positioning') {
      const x = average(panel.x.values);
      const y = average(panel.y.values);
      const above = panel.labels.filter((_, i) => panel.x.values[i] > x && panel.y.values[i] > y);
      if (above.length === 1) return `${above[0]} alone is above average on both measures`;
      if (!above.length) return 'No option is above average on both measures';
    }
    if (panel.kind === 'mekko') {
      const totals = panel.labels.map((_, i) => panel.segments.reduce((sum, s) => sum + s.values[i], 0));
      const largest = Math.max(...totals);
      if (largest > 0 && totals.filter((total) => total === largest).length === 1) {
        return `${panel.labels[totals.indexOf(largest)]} has the largest total across segments`;
      }
    }
  }
  return '';
}
const topicOf = (title) => title.replace(/(?:: (?:detail|in short|what it means|before and after))?(?: \(cont\.\))?$|: [^:]* before and after$/, '');
const isShift = (s) => s.series?.map((x) => x.name).join() === 'Before,After';
const key = (panel) => JSON.stringify([panel.kind, panel.categories, panel.series, panel.rows, panel.labels, panel.after]);
const short = (label) => String(label).split(':')[0].trim();

/** Joins table pages that were split earlier (same header, or the same first column). */
function joinTables(tables) {
  const out = [];
  for (const rows of tables) {
    const last = out.at(-1);
    if (last && last[0].join() === rows[0].join()) last.push(...rows.slice(1));
    else if (last && last.length === rows.length && last.every((r, i) => r[0] === rows[i][0])) last.forEach((r, i) => r.push(...rows[i].slice(1)));
    else out.push(rows.map((r) => [...r]));
  }
  return out;
}

function panelsFrom(slides, topic) {
  const panels = [];
  const insights = [];
  for (const s of slides) {
    insights.push(...(s.insights ?? []));
    if (s.takeaway) insights.push(s.takeaway.replace(/\.?$/, '.'));
    if (s.type === 'dashboard') panels.push({ kind: 'stats', title: topic, metrics: s.metrics });
    if (s.type !== 'table') {
      const unit = s.unit ?? '';
      if (isShift(s)) {
        const [before, after] = s.series.map((x) => x.values);
        const measure = s.title.match(/: ([^:]+) before and after/)?.[1];
        panels.push({ kind: 'dumbbell', title: measure ? `${measure}: before and after` : 'Before and after', labels: s.categories.map(short), before, after, unit });
        insights.push(...shiftInsights(s.categories, before, after, unit));
      } else {
        panels.push({ kind: 'chart', title: s.series.map((x) => x.name).slice(0, 3).join(' vs '), chartType: s.chartType, categories: s.categories.map(short), series: s.series, unit });
        if (s.series.length === 1) insights.push(...seriesInsights(s.series[0].name, s.categories, s.series[0].values, unit));
      }
    }
  }
  for (const rows of joinTables(slides.filter((s) => s.type === 'table').map((s) => s.rows))) {
    const numbers = numericColumns(rows);
    panels.push({ kind: numbers.length ? 'databars' : 'grid', title: 'Detail', rows: rows.slice(0, 9) });
    for (let k = 9; k < rows.length; k += 8) panels.push({ kind: numbers.length ? 'databars' : 'grid', title: 'Detail (cont.)', rows: [rows[0], ...rows.slice(k, k + 8)] });
    insights.push(...tableInsights(rows));
    const labels = rows.slice(1, 9).map((r) => short(r[0]));
    // Two measures over three or more options place each on a two-by-two.
    if (numbers.length >= 2 && rows.length >= 4 && rows.length <= 9 && !/^(y\d|20\d\d|q\d)/i.test(labels[0])) {
      const [a, b] = numbers;
      const sameUnit = numbers.length >= 2 && numbers.every((n) => n.unit === a.unit && n.values.every((v) => v >= 0));
      if (sameUnit && !a.unit) {
        panels.push({ kind: 'mekko', title: 'Size and mix', labels, segments: numbers.slice(0, 4).map((n) => ({ name: n.name, values: n.values.slice(0, 8) })) });
      }
      panels.push({ kind: 'positioning', title: `${b.name} against ${a.name}`, labels, x: { name: a.name, unit: a.unit, values: a.values.slice(0, 8) }, y: { name: b.name, unit: b.unit, values: b.values.slice(0, 8) } });
    }
    // A table of figures with no chart yet gets a small one.
    if (numbers.length && !panels.some((p) => p.kind === 'chart')) {
      const cols = numbers.filter((n) => n.unit === numbers[0].unit).slice(0, 3);
      panels.push({ kind: 'chart', title: cols.map((c) => c.name).join(' vs '), chartType: cols.length > 1 ? 'bar' : 'hbar', categories: labels, series: cols.map((c) => ({ name: c.name, values: c.values.slice(0, 8) })), unit: cols[0].unit });
    }
  }
  const seen = new Set();
  // "Growth (%): highest..." from a chart and "Growth: highest..." from its table are one fact.
  const facts = new Map(insights.map((t) => [t.replace(/^([^:(]+?) ?\([^)]*\):/, '$1:'), t]));
  return { panels: panels.filter((p) => !seen.has(key(p)) && seen.add(key(p))), insights: [...facts.values()] };
}

/** Packs panels into pages of at most three; a long table gets only one small neighbour. */
function pages(panels) {
  const stats = panels.filter((p) => p.kind === 'stats').slice(0, 1);
  const rest = panels.filter((p) => p.kind !== 'stats');
  const weight = (p) => ((p.kind === 'databars' || p.kind === 'grid') && p.rows.length > 5 ? 2 : p.kind === 'mekko' || p.kind === 'positioning' ? 1.5 : 1);
  const out = [];
  let page = [...stats];
  // A strip of figures leaves room for one exhibit of a good size.
  let load = stats.length * 1.5;
  for (const p of rest) {
    if (page.length && (load + weight(p) > 3 || page.length === 3)) {
      out.push(page);
      page = [];
      load = 0;
    }
    page.push(p);
    load += weight(p);
  }
  if (page.length) out.push(page);
  return out;
}

export function composeSpec(spec, { advisory = false } = {}) {
  const slides = [];
  for (let i = 0; i < spec.slides.length; i++) {
    const first = spec.slides[i];
    if (!DATA.has(first.type)) {
      slides.push(first);
      continue;
    }
    const topic = first.kicker ?? topicOf(first.title);
    const group = [first];
    while (DATA.has(spec.slides[i + 1]?.type) && (spec.slides[i + 1].kicker ?? topicOf(spec.slides[i + 1].title)) === topic) group.push(spec.slides[++i]);
    const { panels, insights } = panelsFrom(group, topic);
    const split = pages(panels);
    const conclusion = advisory && !first.kicker ? insights.find((fact) => fact.length <= 110) : '';
    const title = first.kicker ? first.title : conclusion?.replace(/\.$/, '') || topic;
    const kicker = first.kicker || (conclusion ? topic : '');
    const supporting = advisory ? insights.filter((fact) => fact.replace(/\.$/, '') !== title.replace(/\.$/, '')) : insights;
    const sources = [...new Set(group.map((slide) => slide.source).filter(Boolean))];
    const notes = [...new Set(group.map((slide) => slide.notes).filter(Boolean))].join('\n\n');
    split.forEach((part, n) => {
      // Each page takes the next facts; when they run out, it repeats nothing.
      const facts = supporting.slice(n * 3, n * 3 + 3);
      const continuation = advisory && n ? continuationHeadline(part) : '';
      slides.push({
        type: 'exhibit',
        title: n && advisory ? continuation || `${topic} (continued)` : `${title}${n ? ' (cont.)' : ''}`,
        ...(continuation ? { kicker: topic } : kicker && (!advisory || !n) ? { kicker } : {}),
        ...(sources.length ? { source: sources.join(' / ') } : {}),
        ...(notes && !n ? { notes } : {}),
        panels: part,
        insights: facts,
      });
    });
  }
  return { ...spec, slides: slides.slice(0, 60) };
}
