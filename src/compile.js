import { PAGE } from './page.js';
import { visuals } from './visuals.js';
import { exhibitPage } from './exhibits.js';
import { chartColors, mix } from './colors.js';
import { parseCell } from './numbers.js';
import { pickIcon } from '../public/icons.js';

export { PAGE };

const M = 0.6; // side margin
const W = PAGE.w - 2 * M;
const TOP = 1.75; // body starts here
const BODY_H = 4.95;
const WHITE = '#FFFFFF';
const GAIN = '#DFF1E4';
const LOSS = '#FBE3E0';

/** Largest font size (points) at which text should fit a box of w by h inches. An estimate, not a measurement. */
export function fitSize(text, w, h, max, min) {
  for (let size = max; size > min; size -= 1) {
    const perLine = Math.max(1, Math.floor((w * 72 - 14) / (size * 0.54)));
    const lines = String(text).split('\n').reduce((n, l) => n + Math.max(1, Math.ceil(l.length / perLine)), 0);
    if ((lines * size * 1.25) / 72 <= h - 0.1) return size;
  }
  return min;
}

function makers(tpl) {
  const c = tpl.colors;
  const rect = (x, y, w, h, fill, type = 'rect') => ({ type: tpl.look?.advisory && type === 'roundRect' ? 'rect' : type, x, y, w, h, fill });
  const icon = (name, x, y, size, fill = WHITE) => ({ type: 'icon', name, x, y, w: size, h: size, fill });
  return {
    rect,
    icon,
    /** An icon centred on a colored disc. */
    disc: (name, x, y, size, fill, ink = WHITE) => [rect(x, y, size, size, fill, 'ellipse'), icon(name, x + size * 0.22, y + size * 0.22, size * 0.56, ink)],
    text: (x, y, w, h, text, { max = 18, min = 14, color = c.text, heading = false, fine = false, ...rest } = {}) => {
      // Nothing on a slide goes below 14 points; only source, footer and page number use 12.
      const low = fine ? 12 : Math.max(14, min);
      return {
        type: 'text', x, y, w, h, text, size: fitSize(text, w - (rest.bullets ? 0.35 : 0), h, Math.max(low, max), low), color,
        font: heading ? tpl.headingFont : tpl.bodyFont, bold: false, italic: false, bullets: false, align: 'left', valign: 'top', ...rest,
      };
    },
  };
}

function advisoryHeader(tpl, s, m) {
  const c = tpl.colors;
  return [
    m.rect(M, 0.32, 0.43, 0.045, c.accent),
    ...(s.kicker ? [m.text(M + 0.52, 0.14, W - 0.52, 0.42, s.kicker.toUpperCase(), { max: 12, fine: true, bold: true, color: c.muted, valign: 'middle' })] : []),
    m.text(M, 0.54, W, 0.88, s.title, { max: 28, min: 20, heading: true, bold: true, color: c.primary, valign: 'middle' }),
    m.rect(M, 1.5, W, 0.02, mix(c.muted, 0.6)),
  ];
}

function advisoryCover(tpl, s, m) {
  const c = tpl.colors;
  const light = s.type !== 'title';
  const ink = light ? c.primary : WHITE;
  const panel = light ? mix(c.primary, 0.92) : mix(c.primary, 0.1);
  const rule = light ? c.accent : mix(c.accent, 0.45);
  const rail = 9.28;
  const edge = PAGE.w - M;
  const width = rail - M - 0.38;
  const titleBox = m.text(M, 1.65, width, 2.75, s.title, { max: 43, min: 24, heading: true, bold: true, color: ink, valign: 'bottom' });
  const motif = [
    [rail + 0.54, 2.05, 1.14, 0.24],
    [rail + 1.13, 2.83, 1.73, 0.24],
    [rail + 1.72, 3.61, 2.31, 0.24],
  ];
  const art = s.image && s.type === 'title'
    ? [{ type: 'image', x: rail + 0.24, y: 2.1, w: edge - rail - 0.18, h: 2.45, data: s.image }]
    : motif.map(([x, y, w, h], i) => m.rect(x - w / 2 + 0.5, y, w + 0.32, h, i === 2 ? rule : (light ? mix(c.primary, 0.25) : mix(c.primary, 0.61))));
  return {
    background: light ? c.background : c.primary,
    elements: [
      m.rect(rail, 0, PAGE.w - rail, PAGE.h, panel),
      m.rect(M, 0.76, 0.78, 0.06, rule),
      ...art,
      ...(s.type === 'title' && !tpl.logo ? [m.text(M, 0.91, width, 0.42, 'VIZZ PPT INTELLIGENCE', { max: 12, fine: true, bold: true, color: WHITE })] : []),
      ...(s.type === 'section' && s.number ? [m.text(M, 1.04, width, 0.48, String(s.number).padStart(2, '0'), { max: 16, bold: true, color: c.accent })] : []),
      titleBox,
      ...(s.subtitle ? [m.text(M, 4.62, width, 1.34, s.subtitle, { max: 18, min: 14, color: light ? c.muted : WHITE })] : []),
    ],
  };
}

function advisoryRows(s, { c, m, x, y, w, h }) {
  const agenda = s.type === 'agenda';
  const items = agenda ? s.items.map((title) => ({ title })) : s.type === 'process' ? s.steps : s.items;
  const rowH = Math.min(1.28, h / items.length);
  const lead = agenda ? 0.73 : Math.min(3.18, w / 3);
  return items.flatMap(({ title, detail }, i) => {
    const top = y + i * rowH;
    const line = m.rect(x, top, w, 0.02, mix(c.muted, 0.72));
    const number = s.type === 'process' ? `${i + 1 + (s.start ?? 0)}. ` : '';
    if (agenda) return [
      line,
      m.text(x, top + 0.04, lead, rowH - 0.05, String(i + 1).padStart(2, '0'), { max: 16, bold: true, color: c.accent, valign: 'middle' }),
      m.text(x + lead, top + 0.04, w - lead, rowH - 0.05, title, { max: 19, bold: true, valign: 'middle' }),
    ];
    if (!title || !detail) return [line, m.text(x, top + 0.05, w, rowH - 0.08, number + (title || detail), { max: 19, bold: !!title, color: title ? c.primary : c.text, valign: 'middle' })];
    return [
      line,
      m.text(x, top + 0.05, lead - 0.12, rowH - 0.08, number + title, { max: 17, bold: true, color: c.primary, valign: 'middle' }),
      m.text(x + lead, top + 0.05, w - lead, rowH - 0.08, detail, { max: 17, valign: 'middle' }),
    ];
  });
}

function header(tpl, s, m, index) {
  if (tpl.look?.advisory) return advisoryHeader(tpl, s, m);
  const c = tpl.colors;
  const band = tpl.style === 'band';
  const icons = tpl.look?.icons !== false;
  const width = icons ? W - 1.05 : W;
  // A kicker names the topic above a headline that states the conclusion.
  const title = (color) => [
    ...(s.kicker ? [m.text(M, 0.12, width, 0.36, s.kicker.toUpperCase(), { max: 14, bold: true, color: band ? WHITE : c.accent })] : []),
    m.text(M, s.kicker ? 0.48 : 0.4, width, s.kicker ? 0.95 : 1.0, s.title, { max: s.kicker ? 26 : 30, min: 20, heading: true, bold: true, color, valign: 'middle' }),
  ];
  const mark = icons ? m.disc(pickIcon(s.title, index), PAGE.w - M - 0.8, 0.45, 0.8, band ? WHITE : c.primary, band ? c.primary : WHITE) : [];
  if (band) return [m.rect(0, 0, PAGE.w, 1.5, c.primary), ...title(WHITE), ...mark];
  if (tpl.style === 'bar') return [m.rect(0, 0.4, 0.18, 1.0, c.accent), ...title(c.primary), ...mark];
  if (tpl.style === 'rule') return [...title(c.primary), m.rect(M, 1.48, W, 0.03, c.primary), m.rect(M, 1.48, 1.8, 0.07, c.accent), ...mark];
  return [...title(c.text), m.rect(M + 0.1, 1.45, 0.9, 0.08, c.accent), ...mark];
}

function cover(tpl, s, m, index) {
  if (tpl.look?.advisory) return advisoryCover(tpl, s, m);
  const c = tpl.colors;
  const dark = s.type !== 'section';
  const fg = dark ? WHITE : c.primary;
  const background = dark ? c.primary : c.surface;
  const tint = (amount) => (dark ? mix(c.primary, amount) : mix(c.primary, 1 - amount));
  const name = s.type === 'closing' ? 'flag' : s.type === 'title' ? 'bars' : pickIcon(`${s.title} ${s.subtitle}`, index);
  const divider = s.type === 'section' ? tpl.look?.divider : null;
  if (divider === 'numbered') {
    return {
      background: c.primary,
      elements: [
        m.rect(0, 4.1, PAGE.w, 3.4, c.accent),
        ...(s.number ? [m.text(M, 1.3, 6, 2.5, String(s.number).padStart(2, '0'), { max: 130, min: 80, heading: true, bold: true, color: WHITE, valign: 'bottom' })] : []),
        m.text(M, 4.5, W - 1.5, 1.8, s.title, { max: 44, min: 24, heading: true, bold: true, color: WHITE }),
        m.icon(name, PAGE.w - M - 1.3, 5.6, 1.2),
      ],
    };
  }
  if (divider === 'block') {
    return {
      background: c.primary,
      elements: [
        m.rect(M, 4.35, 1.8, 0.1, c.accent),
        m.text(M, 1.9, W - 2.5, 2.3, s.title, { max: 48, min: 24, heading: true, bold: true, color: WHITE, valign: 'bottom' }),
        ...m.disc(name, PAGE.w - M - 2.0, 2.7, 1.8, c.accent),
      ],
    };
  }
  if (s.type === 'closing') {
    return {
      background,
      elements: [
        m.rect(0, 6.6, PAGE.w, 0.9, tint(0.1)),
        m.rect(0, 6.6, PAGE.w * 0.35, 0.12, c.accent),
        ...m.disc(name, PAGE.w / 2 - 0.65, 0.9, 1.3, c.accent),
        m.text(M, 2.4, W, 1.9, s.title, { max: 48, min: 24, heading: true, bold: true, color: fg, align: 'center', valign: 'bottom' }),
        m.rect(PAGE.w / 2 - 0.75, 4.45, 1.5, 0.1, c.accent),
        ...(s.subtitle ? [m.text(M, 4.8, W, 1.1, s.subtitle, { max: 22, min: 12, color: dark ? WHITE : c.muted, align: 'center' })] : []),
      ],
    };
  }
  return {
    background,
    elements: [
      // Cover art when there is some, otherwise layered circles; then a small bar motif.
      ...(s.image
        ? [m.rect(8.12, 1.52, 4.96, 3.4, c.accent), { type: 'image', x: 8.2, y: 1.6, w: 4.8, h: 3.2, data: s.image }]
        : [m.rect(8.7, 1.35, 4.6, 4.6, tint(0.1), 'ellipse'), m.rect(9.35, 2.0, 3.3, 3.3, tint(0.2), 'ellipse'), ...m.disc(name, 10.05, 2.7, 1.9, c.accent)]),
      ...[0.5, 0.8, 1.15, 1.55].map((h, i) => m.rect(8.8 + i * 0.42, 7.5 - h, 0.28, h, i === 3 ? c.accent : tint(0.3))),
      m.rect(0, 0, 0.22, 7.5, c.accent),
      m.text(M, 1.5, 7.9, 2.7, s.title, { max: 46, min: 22, heading: true, bold: true, color: fg, valign: 'bottom' }),
      m.rect(M + 0.1, 4.45, 1.5, 0.1, c.accent),
      ...(s.subtitle ? [m.text(M, 4.8, 7.9, 1.6, s.subtitle, { max: 20, min: 11, color: dark ? WHITE : c.muted })] : []),
    ],
  };
}

/** Soft green for gains and red for losses, for cells written with a sign. */
function heatFills(rows) {
  const fills = rows.map((row, i) => row.map((cell, k) => {
    const n = i && k ? parseCell(cell) : null;
    if (!n || !/^[+-]/.test(cell.trim())) return null;
    return n.value < 0 ? LOSS : n.value > 0 ? GAIN : null;
  }));
  return fills.flat().some(Boolean) ? fills : null;
}

function body(tpl, s, m) {
  const c = tpl.colors;
  const out = [];
  const grid = (n, gap = 0.3) => {
    const w = (W - gap * (n - 1)) / n;
    return { w, x: (i) => M + i * (w + gap) };
  };
  // A takeaway banner takes the bottom of the slide, so graphics above it get shorter.
  const banner = !!s.takeaway && s.type !== 'exhibit';
  // The data-first look keeps everything grey except the one thing that matters.
  const series = tpl.look?.greyBars ? ['#B5B5B5', c.accent, '#6E6E6E', '#D4D4D4', '#8F8F8F', '#454545'] : chartColors(c);
  const bottom = banner ? 5.7 : TOP + BODY_H;
  if (banner) {
    if (tpl.look?.advisory) {
      out.push(m.rect(M, 5.87, W, 0.83, c.surface), m.rect(M, 5.87, 0.055, 0.83, c.accent));
      out.push(m.text(M + 0.17, 5.87, W - 0.3, 0.83, s.takeaway, { max: 17, bold: true, color: c.primary, valign: 'middle' }));
    } else {
      out.push(m.rect(M, 5.8, W, 0.9, c.primary, 'roundRect'));
      out.push(...m.disc('bulb', M + 0.15, 5.95, 0.6, c.accent));
      out.push(m.text(M + 0.95, 5.8, W - 1.15, 0.9, s.takeaway, { max: 20, bold: true, color: WHITE, valign: 'middle' }));
    }
  }
  if (s.type === 'exhibit') {
    out.push(...exhibitPage(s, { c, m, series, font: tpl.bodyFont, x: M, y: TOP, w: W, h: 5.0, advisory: tpl.look?.advisory }));
    return out.filter((e) => e.type !== 'text' || e.text);
  }
  if (tpl.look?.advisory && ['agenda', 'cards', 'process'].includes(s.type)) {
    out.push(...advisoryRows(s, { c, m, x: M, y: TOP + 0.1, w: W, h: bottom - TOP - 0.1 }));
    return out;
  }
  if (Object.hasOwn(visuals, s.type)) {
    out.push(...visuals[s.type](s, { c, m, series, font: tpl.bodyFont, x: M, y: TOP + 0.1, w: W, h: bottom - TOP - 0.1 }));
    return out.filter((e) => e.type !== 'text' || e.text);
  }
  const bulletBox = (x, y, w, h, bullets, max) => m.text(x, y, w, h, bullets.join('\n'), { max, min: 11, bullets: true });

  switch (s.type) {
    case 'bullets':
      out.push(bulletBox(M, TOP + 0.15, W, bottom - TOP - 0.3, s.bullets, 22));
      break;
    case 'columns': {
      const g = grid(s.columns.length);
      s.columns.forEach((col, i) => {
        out.push(m.rect(g.x(i), TOP + 0.1, g.w, 0.8, i % 2 ? c.accent : c.primary, 'roundRect'));
        out.push(m.icon(pickIcon(col.heading, i), g.x(i) + 0.2, TOP + 0.25, 0.5));
        out.push(m.text(g.x(i) + 0.8, TOP + 0.1, g.w - 0.9, 0.8, col.heading, { max: 20, bold: true, color: WHITE, valign: 'middle' }));
        out.push(m.rect(g.x(i), TOP + 1.0, g.w, bottom - TOP - 1.0, c.surface, 'roundRect'));
        if (col.bullets.length) out.push(bulletBox(g.x(i) + 0.1, TOP + 1.2, g.w - 0.2, bottom - TOP - 1.4, col.bullets, 20));
      });
      break;
    }
    case 'kpi': {
      const g = grid(s.metrics.length);
      const h = bottom - TOP - 0.2;
      s.metrics.forEach((k, i) => {
        const tone = i % 2 ? c.accent : c.primary;
        const y = TOP + 0.1;
        out.push(m.rect(g.x(i), y, g.w, h, c.surface, 'roundRect'), m.rect(g.x(i) + 0.25, y + h - 0.09, g.w - 0.5, 0.09, tone));
        out.push(...m.disc(pickIcon(k.label, i), g.x(i) + g.w / 2 - 0.55, y + 0.25, 1.1, tone));
        out.push(m.text(g.x(i), y + 1.5, g.w, h * 0.32, k.value, { max: 60, min: 22, heading: true, bold: true, color: c.primary, align: 'center', valign: 'middle' }));
        out.push(m.text(g.x(i) + 0.15, y + 1.55 + h * 0.32, g.w - 0.3, h - 1.75 - h * 0.32, k.label, { max: 18, color: c.text, align: 'center' }));
      });
      break;
    }
    case 'chart': {
      const round = s.chartType === 'pie' || s.chartType === 'doughnut';
      const withStats = tpl.look?.stats !== false;
      const side = 3.6;
      const w = withStats ? W - side - 0.25 : W;
      const h = bottom - TOP - 0.15;
      const single = s.series.length === 1;
      const values = s.series[0].values;
      const unit = s.unit ?? '';
      const show = (v) => `${Number(v.toFixed(2)).toLocaleString('en-US')}${unit}`;
      out.push(m.rect(M, TOP + 0.05, w, h + 0.05, c.surface, 'roundRect'));
      out.push({
        type: 'chart', x: M + 0.1, y: TOP + 0.15, w: w - 0.2, h: h - 0.15, chartType: s.chartType, categories: s.categories, series: s.series,
        colors: series, font: tpl.bodyFont, color: c.text, ...(unit ? { unit } : {}),
        ...(single && !round && s.chartType !== 'line' && s.chartType !== 'area' ? { highlight: values.indexOf(Math.max(...values)) } : {}),
      });
      // Large summary figures read straight from the chart's own data.
      const all = s.series.flatMap((x) => x.values.map((v, i) => ({ v, label: single ? s.categories[i] : `${x.name}, ${s.categories[i]}` })));
      const high = all.reduce((a, b) => (b.v > a.v ? b : a));
      const low = all.reduce((a, b) => (b.v < a.v ? b : a));
      const stats = [
        { value: show(high.v), label: `${round ? 'Largest' : 'Highest'}: ${high.label}`, icon: 'up', fill: c.primary },
        { value: show(low.v), label: `${round ? 'Smallest' : 'Lowest'}: ${low.label}`, icon: 'down', fill: c.accent },
      ];
      const th = (h + 0.05 - 0.2) / 2;
      (withStats ? stats : []).forEach((stat, i) => {
        const x = M + w + 0.25;
        const y = TOP + 0.05 + i * (th + 0.2);
        out.push(m.rect(x, y, side, th, stat.fill, 'roundRect'), m.icon(stat.icon, x + side - 0.75, y + 0.2, 0.55));
        out.push(m.text(x + 0.2, y + 0.12, side - 1.05, th * 0.5, stat.value, { max: 44, min: 28, heading: true, bold: true, color: WHITE, valign: 'middle' }));
        out.push(m.text(x + 0.2, y + 0.12 + th * 0.5, side - 0.35, th * 0.5 - 0.16, stat.label, { max: 18, color: WHITE }));
      });
      break;
    }
    case 'table': {
      const longest = Math.max(...s.rows.flat().map((v) => v.length));
      const size = longest > 45 || s.rows[0].length > 4 ? 16 : 20;
      const fills = heatFills(s.rows);
      out.push({
        type: 'table', x: M, y: TOP + 0.15, w: W, h: Math.min(bottom - TOP - 0.2, s.rows.length * (longest > 45 ? 0.95 : 0.8)), rows: s.rows, size,
        font: tpl.bodyFont, color: c.text, headerFill: c.primary, headerColor: WHITE, lineColor: mix(c.muted, 0.7), ...(fills ? { fills } : {}),
      });
      break;
    }
    case 'process': {
      const g = grid(s.steps.length, 0.08);
      const detailed = s.steps.some((x) => x.detail);
      s.steps.forEach((step, i) => {
        const tone = i % 2 ? c.accent : c.primary;
        out.push(m.rect(g.x(i), 1.95, g.w, 1.1, tone, 'chevron'));
        out.push(m.icon(pickIcon(`${step.title} ${step.detail}`, i), g.x(i) + g.w / 2 - 0.32, 2.18, 0.64));
        out.push(m.rect(g.x(i), 3.25, g.w - 0.12, bottom - 3.35, c.surface, 'roundRect'));
        out.push(m.text(g.x(i), 3.4, g.w - 0.12, 0.75, String(i + 1 + (s.start ?? 0)).padStart(2, '0'), { max: 32, heading: true, bold: true, color: tone, align: 'center' }));
        out.push(m.text(g.x(i) + 0.05, 4.2, g.w - 0.22, detailed ? 0.9 : bottom - 4.4, step.title, { max: 22, bold: true, color: c.primary, align: 'center' }));
        if (step.detail) out.push(m.text(g.x(i) + 0.05, 5.15, g.w - 0.22, bottom - 5.3, step.detail, { max: 18, align: 'center' }));
      });
      break;
    }
    case 'matrix': {
      const w = (W - 0.15) / 2;
      const h = (bottom - TOP - 0.55) / 2;
      const swot = ['shield', 'warning', 'up', 'bolt'];
      s.quadrants.forEach((q, i) => {
        const x = M + (i % 2) * (w + 0.15);
        const y = TOP + 0.1 + Math.floor(i / 2) * (h + 0.15);
        const tone = i % 3 ? c.accent : c.primary;
        const name = q.heading === ['Strengths', 'Weaknesses', 'Opportunities', 'Threats'][i] ? swot[i] : pickIcon(q.heading, i);
        out.push(m.rect(x, y, w, h, c.surface, 'roundRect'), m.rect(x, y + 0.15, 0.09, h - 0.3, tone));
        out.push(...m.disc(name, x + w - 1.0, y + 0.2, 0.8, tone));
        out.push(m.text(x + 0.25, y + 0.2, w - 1.4, 0.6, q.heading, { max: 22, bold: true, color: c.primary, valign: 'middle' }));
        if (q.detail) out.push(m.text(x + 0.25, y + 0.9, w - 1.4, h - 1.0, q.detail, { max: 18 }));
      });
      const axes = [s.xAxis && `Across: ${s.xAxis} →`, s.yAxis && `Down to up: ${s.yAxis} ↑`].filter(Boolean).join('     ');
      if (axes) out.push(m.text(M, TOP + 2 * h + 0.3, W, 0.35, axes, { max: 13, color: c.muted, align: 'center' }));
      break;
    }
  }
  return out.filter((e) => e.type !== 'text' || e.text);
}

/** Turns a validated spec plus a brand template into positioned, editable elements. */
export function compileDeck(spec, tpl) {
  const m = makers(tpl);
  const c = tpl.colors;
  const slides = spec.slides.map((s, i) => {
    const isCover = ['title', 'section', 'closing'].includes(s.type);
    const page = isCover ? cover(tpl, s, m, i) : { background: c.background, elements: [...header(tpl, s, m, i), ...body(tpl, s, m)] };
    if (!isCover) {
      if (tpl.look?.advisory) page.elements.push(m.rect(M, 6.79, W, 0.02, mix(c.muted, 0.7)));
      const source = tpl.look?.advisory ? { y: 6.81, w: W - (tpl.logo ? 2.0 : 0), h: 0.42 } : { y: 6.75, w: 8, h: 0.3 };
      if (s.source) page.elements.push(m.text(M, source.y, source.w, source.h, `Source: ${s.source}`, { max: 12, fine: true, color: c.muted, valign: 'middle' }));
      if (tpl.footer) page.elements.push(m.text(M, 7.1, 6, 0.3, tpl.footer, { max: 12, fine: true, color: c.muted }));
      page.elements.push(m.text(PAGE.w - M - 0.8, 7.1, 0.8, 0.3, String(i + 1), { max: 12, fine: true, color: c.muted, align: 'right' }));
    }
    if (tpl.logo && (!isCover || s.type === 'title')) {
      const ratio = tpl.logoRatio || 1;
      const h = Math.min(0.55, 1.8 / ratio);
      const w = h * ratio;
      // Below the title icon on content slides, top right on the cover.
      page.elements.push({ type: 'image', x: PAGE.w - M - w, y: s.type === 'title' ? 0.4 : 6.75, w, h, data: tpl.logo });
    }
    return { background: page.background, notes: s.notes ?? '', elements: page.elements };
  });
  return { title: spec.title, templateId: tpl.id, slides };
}
