import { PAGE } from './page.js';
import { paginate } from './paginate.js';
import { ICONS } from '../public/icons.js';

export const SLIDE_TYPES = ['title', 'section', 'bullets', 'columns', 'kpi', 'chart', 'table', 'process', 'matrix', 'closing',
  'agenda', 'cards', 'timeline', 'funnel', 'pyramid', 'cycle', 'rings', 'waterfall', 'dashboard', 'exhibit'];
export const CHART_TYPES = ['bar', 'hbar', 'stacked', 'line', 'area', 'pie', 'doughnut'];
export const SHAPE_TYPES = ['rect', 'ellipse', 'roundRect', 'chevron'];
const ELEMENT_TYPES = ['text', ...SHAPE_TYPES, 'icon', 'image', 'table', 'chart'];
const HEX = /^#[0-9a-f]{6}$/i;
export const IMAGE_DATA = /^data:image\/(png|jpeg|gif);base64,[A-Za-z0-9+/=]+$/;

export const color = (v, fallback) => (typeof v === 'string' && HEX.test(v) ? v.toUpperCase() : fallback);
const str = (v, max = 300) => (typeof v === 'string' || typeof v === 'number' ? String(v).slice(0, max).trim() : '');
const list = (v, max) => (Array.isArray(v) ? v.slice(0, max) : []);
const strings = (v, max, len = 300) => list(v, max).map((s) => str(s, len)).filter(Boolean);
const clamp = (v, min, max, fallback = min) => (Number.isFinite(Number(v)) ? Math.min(max, Math.max(min, Number(v))) : fallback);
const font = (v) => str(v, 40).replace(/[^\w \-]/g, '') || 'Calibri';

function need(cond, i, message) {
  if (!cond) throw new Error(`Slide ${i + 1}: ${message}`);
}

const titled = (v, max) => list(v, max).map((x) => ({ title: str(x?.title, 90), detail: str(x?.detail, 220) })).filter((x) => x.title || x.detail);
const isNumber = (v) => v !== null && v !== '' && Number.isFinite(Number(v));

function chartData(raw, s, i) {
  s.chartType = CHART_TYPES.includes(raw.chartType) ? raw.chartType : 'bar';
  s.categories = list(raw.categories, 24).map((c) => str(c, 40));
  need(s.categories.length, i, 'categories are required');
  s.series = list(raw.series, 6).map((x) => ({
    name: str(x?.name, 40) || 'Series',
    values: s.categories.map((_, k) => {
      const v = x?.values?.[k];
      need(isNumber(v), i, 'every chart value must be a number');
      return Number(v);
    }),
  }));
  need(s.series.length, i, 'series are required');
  if (raw.unit) s.unit = str(raw.unit, 4).replace(/"/g, '');
}

/** Checks one exhibit on an exhibit page. */
function panel(raw, i) {
  const p = { kind: raw?.kind, title: str(raw?.title, 120) };
  const names = (v) => list(v, 8).map((x) => str(x, 60));
  const figures = (v, n) => Array.from({ length: n }, (_, k) => {
    need(isNumber(v?.[k]), i, 'every exhibit value must be a number');
    return Number(v[k]);
  });
  switch (p.kind) {
    case 'stats':
      p.metrics = list(raw.metrics, 4).map((m) => ({ value: str(m?.value, 20), label: str(m?.label, 120) })).filter((m) => m.value);
      need(p.metrics.length, i, 'metrics are required');
      break;
    case 'chart':
      chartData(raw, p, i);
      if (raw.unit) p.unit = str(raw.unit, 4).replace(/"/g, '');
      break;
    case 'dumbbell':
      p.labels = names(raw.labels);
      need(p.labels.length, i, 'labels are required');
      p.before = figures(raw.before, p.labels.length);
      p.after = figures(raw.after, p.labels.length);
      p.unit = str(raw.unit, 4);
      break;
    case 'databars':
    case 'grid': {
      const rows = list(raw.rows, 9).map((r) => list(r, 8).map((c) => str(c, 120)));
      const cols = Math.max(0, ...rows.map((r) => r.length));
      need(rows.length && cols, i, 'rows are required');
      p.rows = rows.map((r) => Array.from({ length: cols }, (_, k) => r[k] ?? ''));
      break;
    }
    case 'positioning':
      p.labels = names(raw.labels);
      need(p.labels.length >= 2, i, 'labels are required');
      for (const axis of ['x', 'y']) p[axis] = { name: str(raw[axis]?.name, 60), unit: str(raw[axis]?.unit, 4), values: figures(raw[axis]?.values, p.labels.length) };
      break;
    case 'mekko':
      p.labels = names(raw.labels);
      need(p.labels.length, i, 'labels are required');
      p.segments = list(raw.segments, 4).map((s) => ({ name: str(s?.name, 40), values: figures(s?.values, p.labels.length).map((v) => Math.max(0, v)) }));
      need(p.segments.length, i, 'segments are required');
      break;
    default:
      need(false, i, `unknown exhibit "${p.kind}"`);
  }
  return p;
}

function slide(raw, i) {
  need(raw && SLIDE_TYPES.includes(raw.type), i, `unknown type "${raw?.type}". Use one of ${SLIDE_TYPES.join(', ')}`);
  const s = { type: raw.type, title: str(raw.title, 160) };
  need(s.title, i, 'title is required');
  if (raw.notes) s.notes = str(raw.notes, 4000);
  if (raw.kicker) s.kicker = str(raw.kicker, 70);
  if (s.type === 'section' && Number.isInteger(raw.number)) s.number = raw.number;
  if (raw.source) s.source = str(raw.source, 300);
  if (raw.takeaway && s.type !== 'chart') s.takeaway = str(raw.takeaway);
  if (raw.insights && s.type !== 'exhibit') s.insights = strings(raw.insights, 4, 240);
  switch (s.type) {
    case 'exhibit':
      s.panels = list(raw.panels, 3).map((p) => panel(p, i));
      need(s.panels.length, i, 'panels are required');
      s.insights = strings(raw.insights, 4, 240);
      break;
    case 'title':
    case 'section':
    case 'closing':
      s.subtitle = str(raw.subtitle);
      if (typeof raw.image === 'string' && IMAGE_DATA.test(raw.image)) s.image = raw.image;
      break;
    case 'bullets':
      s.bullets = strings(raw.bullets, 60);
      need(s.bullets.length, i, 'bullets are required');
      break;
    case 'columns':
      s.columns = list(raw.columns, 4).map((c) => ({ heading: str(c?.heading, 80), bullets: strings(c?.bullets, 6, 200) }));
      need(s.columns.length >= 2, i, 'at least 2 columns are required');
      break;
    case 'kpi':
      s.metrics = list(raw.metrics, 4).map((m) => ({ value: str(m?.value, 20), label: str(m?.label, 120) })).filter((m) => m.value);
      need(s.metrics.length, i, 'metrics are required');
      break;
    case 'chart':
      chartData(raw, s, i);
      s.takeaway = str(raw.takeaway);
      break;
    case 'dashboard':
      chartData(raw, s, i);
      s.metrics = list(raw.metrics, 4).map((m) => ({ value: str(m?.value, 20), label: str(m?.label, 120) })).filter((m) => m.value);
      need(s.metrics.length, i, 'metrics are required');
      break;
    case 'agenda':
      s.items = strings(raw.items, 8, 90);
      need(s.items.length, i, 'items are required');
      break;
    case 'cards':
      s.items = titled(raw.items, 6);
      need(s.items.length, i, 'items are required');
      break;
    case 'timeline':
      s.events = list(raw.events, 8).map((x) => ({ label: str(x?.label, 30), detail: str(x?.detail, 160) })).filter((x) => x.label);
      need(s.events.length >= 2, i, 'at least 2 events are required');
      break;
    case 'funnel':
      s.stages = list(raw.stages, 6).map((x) => ({ label: str(x?.label, 60), value: str(x?.value, 20) })).filter((x) => x.label);
      need(s.stages.length >= 2, i, 'at least 2 stages are required');
      break;
    case 'pyramid':
      s.levels = titled(raw.levels, 5);
      need(s.levels.length >= 2, i, 'at least 2 levels are required');
      break;
    case 'cycle':
      s.steps = titled(raw.steps, 6);
      need(s.steps.length >= 3, i, 'at least 3 steps are required');
      break;
    case 'rings':
      s.metrics = list(raw.metrics, 4).map((m) => {
        need(isNumber(m?.value) && Number(m.value) >= 0 && Number(m.value) <= 100, i, 'each ring value must be a number from 0 to 100');
        return { value: Number(m.value), label: str(m.label, 120) };
      });
      need(s.metrics.length, i, 'metrics are required');
      break;
    case 'waterfall':
      s.items = list(raw.items, 10).map((x) => {
        need(isNumber(x?.value), i, 'every bridge value must be a number');
        return { label: str(x.label, 40), value: Number(x.value) };
      });
      need(s.items.length >= 2, i, 'at least 2 items are required');
      s.unit = str(raw.unit, 8);
      break;
    case 'table': {
      const rows = list(raw.rows, 12).map((r) => list(r, 8).map((c) => str(c, 120)));
      const cols = Math.max(0, ...rows.map((r) => r.length));
      need(rows.length && cols, i, 'rows are required');
      s.rows = rows.map((r) => Array.from({ length: cols }, (_, k) => r[k] ?? ''));
      break;
    }
    case 'process':
      s.steps = list(raw.steps, 6).map((x) => ({ title: str(x?.title, 60), detail: str(x?.detail, 200) })).filter((x) => x.title);
      need(s.steps.length >= 2, i, 'at least 2 steps are required');
      break;
    case 'matrix':
      s.xAxis = str(raw.xAxis, 60);
      s.yAxis = str(raw.yAxis, 60);
      s.quadrants = list(raw.quadrants, 4).map((q) => ({ heading: str(q?.heading, 60), detail: str(q?.detail, 200) }));
      need(s.quadrants.length === 4, i, 'exactly 4 quadrants are required');
      break;
  }
  return s;
}

/** Checks a high-level slide description (from a person or an AI) and splits long bullet slides. */
export function validateSpec(raw) {
  if (!raw || !Array.isArray(raw.slides) || raw.slides.length === 0) throw new Error('A deck needs at least one slide');
  if (raw.slides.length > 60) throw new Error('A deck can have at most 60 slides');
  const slides = raw.slides.map(slide).flatMap(paginate);
  return { title: str(raw.title, 160) || slides[0].title, slides };
}

function element(e) {
  if (!e || !ELEMENT_TYPES.includes(e.type)) return null;
  const w = clamp(e.w, 0.02, PAGE.w, 1);
  const h = clamp(e.h, 0.02, PAGE.h, 1);
  const out = { type: e.type, x: clamp(e.x, 0, PAGE.w - w), y: clamp(e.y, 0, PAGE.h - h), w, h };
  if (e.type === 'text') {
    Object.assign(out, {
      text: typeof e.text === 'string' ? e.text.slice(0, 5000) : '',
      size: clamp(e.size, 6, 120, 18),
      color: color(e.color, '#111111'),
      font: font(e.font),
      bold: !!e.bold,
      italic: !!e.italic,
      bullets: !!e.bullets,
      align: ['left', 'center', 'right'].includes(e.align) ? e.align : 'left',
      valign: ['top', 'middle', 'bottom'].includes(e.valign) ? e.valign : 'top',
    });
  } else if (SHAPE_TYPES.includes(e.type)) {
    out.fill = color(e.fill, '#CCCCCC');
  } else if (e.type === 'icon') {
    if (!Object.hasOwn(ICONS, e.name)) return null;
    Object.assign(out, { name: e.name, fill: color(e.fill, '#333333') });
  } else if (e.type === 'image') {
    if (typeof e.data !== 'string' || !IMAGE_DATA.test(e.data)) return null;
    out.data = e.data;
  } else if (e.type === 'table') {
    const rows = list(e.rows, 30).map((r) => list(r, 12).map((c) => str(c, 300)));
    const cols = Math.max(0, ...rows.map((r) => r.length));
    if (!cols) return null;
    Object.assign(out, {
      rows: rows.map((r) => Array.from({ length: cols }, (_, k) => r[k] ?? '')),
      size: clamp(e.size, 6, 40, 14),
      font: font(e.font),
      color: color(e.color, '#111111'),
      headerFill: color(e.headerFill, '#333333'),
      headerColor: color(e.headerColor, '#FFFFFF'),
      lineColor: color(e.lineColor, '#DDDDDD'),
      ...(Array.isArray(e.fills) ? { fills: rows.map((r, i) => Array.from({ length: cols }, (_, k) => color(e.fills[i]?.[k], null))) } : {}),
    });
  } else {
    const categories = list(e.categories, 24).map((c) => str(c, 40));
    const series = list(e.series, 6).map((s) => ({
      name: str(s?.name, 40) || 'Series',
      values: categories.map((_, k) => clamp(s?.values?.[k], -1e15, 1e15, 0)),
    }));
    if (!categories.length || !series.length) return null;
    const colors = list(e.colors, 8).map((c) => color(c, '#888888'));
    Object.assign(out, {
      chartType: CHART_TYPES.includes(e.chartType) ? e.chartType : 'bar',
      categories,
      series,
      colors: colors.length ? colors : ['#4472C4'],
      ...(e.plain ? { plain: true } : {}),
      ...(e.small ? { small: true } : {}),
      ...(e.unit ? { unit: str(e.unit, 4).replace(/"/g, '') } : {}),
      ...(Number.isInteger(e.highlight) && e.highlight >= 0 && e.highlight < categories.length ? { highlight: e.highlight } : {}),
      font: font(e.font),
      color: color(e.color, '#111111'),
    });
  }
  return out;
}

/** Cleans a positioned deck (as edited in the browser) before it is saved or exported. */
export function validateDeck(raw) {
  if (!raw || !Array.isArray(raw.slides) || !raw.slides.length) throw new Error('A deck needs at least one slide');
  return {
    ...(raw.id ? { id: String(raw.id) } : {}),
    ...(Number.isInteger(raw.revision) ? { revision: raw.revision } : {}),
    title: str(raw.title, 160) || 'Untitled',
    templateId: str(raw.templateId, 60),
    slides: raw.slides.slice(0, 100).map((s) => ({
      background: color(s?.background, '#FFFFFF'),
      notes: str(s?.notes, 4000),
      elements: list(s?.elements, 400).map(element).filter(Boolean),
    })),
  };
}
