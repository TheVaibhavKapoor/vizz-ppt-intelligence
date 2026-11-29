import { ICONS } from './icons.js';

export const PAGE = { w: 13.333, h: 7.5 };
const SVG = 'http://www.w3.org/2000/svg';

export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (key === 'style') Object.assign(el.style, value);
    else if (key in el) el[key] = value;
    else el.setAttribute(key, value);
  }
  el.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}

function s(tag, attrs, text) {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  if (text !== undefined) el.textContent = text;
  return el;
}

/** Preview of a native PowerPoint chart. PowerPoint draws the real one. */
function chart(e) {
  const W = e.w * 100;
  const H = e.h * 100;
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, width: '100%', height: '100%', 'font-family': e.font, 'font-size': e.small ? 17 : 22, fill: e.color });
  const show = (v) => `${v}${e.unit ?? ''}`;
  const round = e.chartType === 'pie' || e.chartType === 'doughnut';
  const stacked = e.chartType === 'stacked';
  const stackedChart = stacked;
  const legend = e.plain ? [] : round ? e.categories : e.series.length > 1 ? e.series.map((x) => x.name) : [];
  const bottom = H - (legend.length ? 34 : 4);
  const colorAt = (i) => e.colors[i % e.colors.length];
  const barColor = (k, i) => (e.highlight === undefined || e.series.length > 1 ? colorAt(k) : colorAt(i === e.highlight ? 1 : 0));
  const labelled = e.categories.length * e.series.length <= 14 && e.chartType !== 'area' && !stackedChart && !(e.chartType === 'line' && e.series.length > 1);
  legend.forEach((name, i) => {
    const x = (W / legend.length) * i + 10;
    svg.append(s('rect', { x, y: H - 20, width: 12, height: 12, fill: colorAt(i) }), s('text', { x: x + 18, y: H - 9 }, name.slice(0, 18)));
  });
  if (round) {
    const values = e.series[0].values.map((v) => Math.max(0, v));
    const total = values.reduce((a, b) => a + b, 0) || 1;
    const r = Math.min(W, bottom) / 2 - 8;
    const hole = e.chartType === 'doughnut' ? r * (e.plain ? 0.74 : 0.55) : 0;
    const cx = W / 2;
    const cy = bottom / 2;
    let angle = -Math.PI / 2;
    values.forEach((v, i) => {
      const sweep = Math.min(v / total, 0.9999) * Math.PI * 2;
      if (!sweep) return;
      const next = angle + sweep;
      const at = (a, radius) => `${cx + radius * Math.cos(a)} ${cy + radius * Math.sin(a)}`;
      const large = sweep > Math.PI ? 1 : 0;
      const d = hole
        ? `M ${at(angle, r)} A ${r} ${r} 0 ${large} 1 ${at(next, r)} L ${at(next, hole)} A ${hole} ${hole} 0 ${large} 0 ${at(angle, hole)} Z`
        : `M ${cx} ${cy} L ${at(angle, r)} A ${r} ${r} 0 ${large} 1 ${at(next, r)} Z`;
      svg.append(s('path', { d, fill: colorAt(i) }));
      angle = next;
    });
    return svg;
  }
  const totals = e.categories.map((_, i) => e.series.reduce((a, x) => a + x.values[i], 0));
  const all = stacked ? totals : e.series.flatMap((x) => x.values);
  const max = Math.max(0, ...all);
  const min = Math.min(0, ...all);
  const range = max - min || 1;
  if (e.chartType === 'hbar') {
    const left = W * 0.24;
    const row = (bottom - 8) / e.categories.length;
    const x = (v) => left + ((v - min) / range) * (W - left - 60);
    e.categories.forEach((c, i) => {
      svg.append(s('text', { x: left - 8, y: 8 + row * (i + 0.5) + 5, 'text-anchor': 'end' }, c.slice(0, 28)));
      const bh = (row * 0.7) / e.series.length;
      e.series.forEach((series, k) => {
        const v = series.values[i];
        const y = 8 + row * i + row * 0.15 + bh * k;
        svg.append(s('rect', { x: Math.min(x(v), x(0)), y, width: Math.abs(x(v) - x(0)), height: bh, fill: barColor(k, i) }));
        if (labelled) svg.append(s('text', { x: Math.max(x(v), x(0)) + 6, y: y + bh / 2 + 7, 'font-weight': 700 }, show(v)));
      });
    });
    return svg;
  }
  const top = 24;
  const base = bottom - 26;
  const y = (v) => base - ((v - min) / range) * (base - top);
  const slot = (W - 20) / e.categories.length;
  const mid = (i) => 10 + slot * (i + 0.5);
  svg.append(s('line', { x1: 10, x2: W - 10, y1: y(0), y2: y(0), stroke: '#BBBBBB' }));
  e.categories.forEach((c, i) => svg.append(s('text', { x: mid(i), y: bottom - 6, 'text-anchor': 'middle' }, c.slice(0, 14))));
  const running = e.categories.map(() => 0);
  e.series.forEach((series, k) => {
    const fill = colorAt(k);
    const points = series.values.map((v, i) => `${mid(i)},${y(v)}`).join(' ');
    if (e.chartType === 'line') {
      svg.append(s('polyline', { points, fill: 'none', stroke: fill, 'stroke-width': 4 }));
    } else if (e.chartType === 'area') {
      svg.append(s('polygon', { points: `${mid(0)},${y(0)} ${points} ${mid(series.values.length - 1)},${y(0)}`, fill, opacity: 0.7 }));
    } else if (stacked) {
      series.values.forEach((v, i) => {
        svg.append(s('rect', { x: mid(i) - slot * 0.3, y: Math.min(y(running[i]), y(running[i] + v)), width: slot * 0.6, height: Math.abs(y(v) - y(0)), fill }));
        running[i] += v;
      });
    } else {
      const bw = (slot * 0.7) / e.series.length;
      series.values.forEach((v, i) => svg.append(s('rect', { x: 10 + slot * i + slot * 0.15 + bw * k, y: Math.min(y(v), y(0)), width: bw, height: Math.abs(y(v) - y(0)), fill: barColor(k, i) })));
    }
    if (labelled) {
      const grouped = e.chartType === 'bar';
      const bw = (slot * 0.7) / e.series.length;
      series.values.forEach((v, i) => svg.append(s('text', {
        x: grouped ? 10 + slot * i + slot * 0.15 + bw * (k + 0.5) : mid(i),
        y: (grouped ? Math.min(y(v), y(0)) : y(v)) - 8, 'text-anchor': 'middle', 'font-weight': 700,
      }, show(v))));
    }
  });
  return svg;
}

export function renderElement(e, scale) {
  const px = (inches) => `${inches * scale}px`;
  const pt = (points) => `${(points / 72) * scale}px`;
  const box = h('div', { className: `el el-${e.type}`, style: { left: px(e.x), top: px(e.y), width: px(e.w), height: px(e.h) } });
  if (['rect', 'ellipse', 'roundRect', 'chevron'].includes(e.type)) {
    box.style.background = e.fill;
    if (e.type === 'ellipse') box.style.borderRadius = '50%';
    if (e.type === 'roundRect') box.style.borderRadius = px(Math.min(0.12, e.h / 4));
    if (e.type === 'chevron') {
      const tip = px(Math.min(e.w, e.h) / 2);
      box.style.clipPath = `polygon(0 0, calc(100% - ${tip}) 0, 100% 50%, calc(100% - ${tip}) 100%, 0 100%, ${tip} 50%)`;
    }
  } else if (e.type === 'icon') {
    const svg = s('svg', { viewBox: '0 0 24 24', width: '100%', height: '100%', preserveAspectRatio: 'none', fill: e.fill });
    for (const shape of ICONS[e.name] ?? []) svg.append(s('path', { d: `M ${shape.map((p) => p.join(' ')).join(' L ')} Z` }));
    box.append(svg);
  } else if (e.type === 'image') {
    box.append(h('img', { src: e.data, alt: '', draggable: false }));
  } else if (e.type === 'text') {
    Object.assign(box.style, {
      fontSize: pt(e.size), color: e.color, fontFamily: `"${e.font}", sans-serif`, fontWeight: e.bold ? '700' : '400',
      fontStyle: e.italic ? 'italic' : 'normal', textAlign: e.align, padding: pt(4),
      justifyContent: { top: 'flex-start', middle: 'center', bottom: 'flex-end' }[e.valign],
    });
    box.append(e.bullets
      ? h('ul', {}, e.text.split('\n').filter(Boolean).map((line) => h('li', { style: { marginBottom: pt(e.size / 3) } }, line)))
      : h('div', { className: 'plain' }, e.text));
  } else if (e.type === 'table') {
    Object.assign(box.style, { fontSize: pt(e.size), color: e.color, fontFamily: `"${e.font}", sans-serif` });
    box.append(h('table', {}, h('tbody', {}, e.rows.map((row, i) => h('tr', { style: { height: px(e.h / e.rows.length) } }, row.map((cell, k) => h('td', {
      style: { border: `1px solid ${e.lineColor}`, padding: `0 ${px(0.08)}`, background: e.fills?.[i]?.[k] ?? '', ...(i === 0 ? { background: e.headerFill, color: e.headerColor, fontWeight: '700' } : {}) },
    }, cell)))))));
  } else if (e.type === 'chart') {
    box.append(chart(e));
  }
  return box;
}

/** A read-only slide. Drawn large, then shrunk, because browsers distort very small text. */
export function renderSlide(slide, width) {
  const base = 960;
  const scale = base / PAGE.w;
  const full = h('div', { className: 'slide', style: { width: `${base}px`, height: `${PAGE.h * scale}px`, background: slide.background, transform: `scale(${width / base})`, transformOrigin: '0 0' } },
    slide.elements.map((e) => renderElement(e, scale)));
  return h('div', { className: 'mini', style: { width: `${width}px`, height: `${(width * PAGE.h) / PAGE.w}px` } }, full);
}
