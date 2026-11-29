// Draws exhibit pages: small charts built from native, editable shapes and PowerPoint
// charts, each with a thin header, next to a column of insights.
import { mix, chartColors } from './colors.js';
import { parseCell } from './numbers.js';
import { numericColumns, show } from './insights.js';
import { pickIcon } from '../public/icons.js';

const WHITE = '#FFFFFF';
const UP = '#2E8B57';
const DOWN = '#C0392B';
const small = { max: 13, min: 12, fine: true };
const clip = (text, w, lines = 1, size = 12) => {
  const room = Math.max(4, Math.floor((w * 72 - 14) / (size * 0.54)) * lines);
  return String(text).length > room ? `${String(text).slice(0, room - 1)}…` : String(text);
};
const range = (values) => {
  const max = Math.max(0, ...values);
  const min = Math.min(0, ...values);
  return { min, max, span: max - min || 1 };
};

const draw = {
  stats(p, { c, m, advisory }, { x, y, w, h }) {
    const n = p.metrics.length;
    const tile = (w - 0.12 * (n - 1)) / n;
    return p.metrics.flatMap((k, i) => {
      const tx = x + i * (tile + 0.12);
      const tone = advisory ? c.primary : i % 2 ? c.accent : c.primary;
      return [
        m.rect(tx, y, tile, h, c.surface),
        ...(advisory
          ? [m.rect(tx, y, tile, 0.026, c.accent)]
          : [m.rect(tx, y, 0.07, h, tone), ...m.disc(pickIcon(k.label, i), tx + tile - 0.5, y + 0.08, 0.4, tone)]),
        m.text(tx + 0.12, y + 0.02, tile - (advisory ? 0.21 : 0.65), h * 0.5, k.value, { max: 24, min: 14, heading: true, bold: true, color: tone, valign: 'middle' }),
        m.text(tx + 0.12, y + h * 0.52, tile - 0.18, h * 0.46, clip(k.label, tile - 0.18, 2), { ...small, color: c.muted }),
      ];
    });
  },

  chart(p, { c, m, series, font }, { x, y, w, h }) {
    const single = p.series.length === 1;
    const values = p.series[0].values;
    return [{
      type: 'chart', x, y, w, h, small: true, chartType: p.chartType, categories: p.categories, series: p.series,
      colors: series ?? chartColors(c), font, color: c.text, ...(p.unit ? { unit: p.unit } : {}),
      ...(single && (p.chartType === 'bar' || p.chartType === 'hbar') ? { highlight: values.indexOf(Math.max(...values)) } : {}),
    }];
  },

  dumbbell(p, { c, m }, { x, y, w, h }) {
    const labelW = Math.min(1.5, w * 0.2);
    const chipW = 0.83;
    const trackX = x + labelW + 0.38;
    const trackW = w - labelW - chipW - 0.93;
    const values = [...p.before, ...p.after];
    const min = Math.min(...values);
    const max = Math.max(...values);
    const span = max - min;
    const px = (v) => trackX + (span ? (v - min) / span : 0.5) * trackW;
    const row = Math.min(0.73, (h - 0.53) / p.labels.length);
    const endpoints = span ? [min, max] : [min];
    const grey = mix(c.muted, 0.45);
    return [
      m.rect(x + w - 2.4, y, 0.13, 0.13, grey, 'ellipse'), m.text(x + w - 2.25, y - 0.08, 0.9, 0.3, 'Before', { ...small, color: c.muted }),
      m.rect(x + w - 1.2, y, 0.13, 0.13, c.accent, 'ellipse'), m.text(x + w - 1.05, y - 0.08, 1.03, 0.3, 'After', { ...small, color: c.muted }),
      ...endpoints.flatMap((value) => [
        m.rect(px(value), y + 0.27, 0.02, row * p.labels.length + 0.07, mix(c.muted, 0.68)),
        m.text(px(value) - 0.33, y + row * p.labels.length + 0.32, 0.66, 0.32, show(value, p.unit), { ...small, color: c.muted, align: 'center' }),
      ]),
      ...p.labels.flatMap((label, i) => {
        const cy = y + 0.3 + row * i + row / 2;
        const a = px(p.before[i]);
        const b = px(p.after[i]);
        const move = p.after[i] - p.before[i];
        const tone = move >= 0 ? UP : DOWN;
        return [
          m.text(x, cy - 0.17, labelW, 0.34, clip(label, labelW), { ...small, bold: true, valign: 'middle' }),
          m.rect(Math.min(a, b), cy - 0.03, Math.max(0.02, Math.abs(b - a)), 0.06, mix(tone, 0.55)),
          m.rect(a - 0.09, cy - 0.09, 0.18, 0.18, grey, 'ellipse'),
          m.rect(b - 0.11, cy - 0.11, 0.22, 0.22, c.accent, 'ellipse'),
          ...(row >= 0.6 ? [
            m.text(a - 0.45, cy + 0.07, 0.9, 0.28, show(p.before[i], p.unit), { ...small, color: c.muted, align: 'center' }),
            m.text(b - 0.45, cy - 0.37, 0.9, 0.28, show(p.after[i], p.unit), { ...small, bold: true, align: 'center' }),
          ] : []),
          m.rect(x + w - chipW, cy - 0.17, chipW, 0.34, mix(tone, 0.85), 'roundRect'),
          m.text(x + w - chipW, cy - 0.17, chipW, 0.34, `${move > 0 ? '+' : ''}${show(move, p.unit === '%' ? ' pp' : p.unit)}`, { ...small, bold: true, color: tone, align: 'center', valign: 'middle' }),
        ];
      }),
    ];
  },

  /** A table whose figures carry their own little bars. */
  databars(p, { c, m }, { x, y, w, h }) {
    const [head, ...body] = p.rows;
    const numbers = new Map(numericColumns(p.rows).map((n) => [n.index, n]));
    const weight = head.map((_, k) => (numbers.has(k) ? 1.3 : Math.min(3, Math.max(1, Math.max(...p.rows.map((r) => r[k].length)) / 14))));
    const total = weight.reduce((a, b) => a + b, 0);
    const widths = weight.map((v) => (v / total) * w);
    const left = (k) => x + widths.slice(0, k).reduce((a, b) => a + b, 0);
    const headH = 0.45;
    const row = Math.min(0.72, (h - headH) / body.length);
    const lines = row >= 0.46 ? 2 : 1;
    return [
      m.rect(x, y + headH - 0.02, w, 0.025, c.primary),
      ...head.map((name, k) => m.text(left(k), y, widths[k], headH, clip(name, widths[k], 2), { ...small, max: 12, bold: true, color: c.primary, valign: 'bottom' })),
      ...body.flatMap((cells, i) => {
        const ry = y + headH + row * i;
        return [
          ...(i % 2 ? [m.rect(x, ry, w, row, c.surface)] : []),
          ...cells.flatMap((cell, k) => {
            const col = numbers.get(k);
            if (!col) return [m.text(left(k), ry, widths[k], row, clip(cell, widths[k], lines), { ...small, max: 12, bold: k === 0, valign: 'middle' })];
            const value = parseCell(cell).value;
            const display = cell.replace(/\s*\([^()]*\)/, '').trim().replace(/^\+/, '');
            const scale = range(col.values);
            // The figure always gets room first; the bar takes what is left.
            const area = Math.max(0, Math.min(widths[k] * 0.45, widths[k] - 0.95));
            const start = left(k) + widths[k] - area - 0.08;
            const zero = start + (-scale.min / scale.span) * area;
            const length = Math.max(0.02, (Math.abs(value) / scale.span) * area);
            if (area < 0.25) return [m.text(left(k), ry, widths[k], row, display, { ...small, max: 12, valign: 'middle', color: value < 0 ? DOWN : c.text })];
            return [
              m.text(left(k), ry, widths[k] - area - 0.1, row, display, { ...small, max: 12, valign: 'middle' }),
              m.rect(value < 0 ? zero - length : zero, ry + row * 0.28, length, row * 0.44, value < 0 ? DOWN : c.accent),
            ];
          }),
        ];
      }),
    ];
  },

  grid(p, { c, font }, { x, y, w, h }) {
    return [{ type: 'table', x, y, w, h: Math.min(h, p.rows.length * 0.8), rows: p.rows, size: 12, font, color: c.text, headerFill: c.primary, headerColor: WHITE, lineColor: mix(c.muted, 0.7) }];
  },

  /** Options placed on two measures, split at the simple averages. */
  positioning(p, { c, m }, { x, y, w, h }) {
    const px0 = x + 0.48;
    const pw = w - 0.56;
    const top = y + 0.32;
    const ph = h - 0.84;
    const scale = (values) => {
      const lo = Math.min(...values);
      const span = Math.max(...values) - lo || 1;
      return (v) => 0.1 + ((v - lo) / span) * 0.8;
    };
    const sx = scale(p.x.values);
    const sy = scale(p.y.values);
    const avg = (v) => v.reduce((a, b) => a + b, 0) / v.length;
    const midX = px0 + sx(avg(p.x.values)) * pw;
    const midY = top + ph - sy(avg(p.y.values)) * ph;
    const axis = (a) => a.unit ? a.name + ' (' + a.unit + ')' : a.name;
    return [
      m.text(x, y - 0.02, w, 0.34, clip(axis(p.y), w), { ...small, bold: true, color: c.muted }),
      m.rect(px0, top, pw, ph, c.surface),
      m.rect(midX, top, pw + px0 - midX, midY - top, mix(c.accent, 0.87)),
      m.rect(midX - 0.008, top, 0.02, ph, mix(c.muted, 0.4)), m.rect(px0, midY - 0.008, pw, 0.02, mix(c.muted, 0.4)),
      m.rect(px0 - 0.03, top, 0.025, ph, c.muted), m.rect(px0, top + ph, pw, 0.025, c.muted),
      ...p.labels.flatMap((label, i) => {
        const dx = px0 + sx(p.x.values[i]) * pw;
        const dy = top + ph - sy(p.y.values[i]) * ph;
        const right = dx + 1.75 < px0 + pw;
        return [
          m.rect(dx - 0.12, dy - 0.12, 0.24, 0.24, i % 2 ? c.accent : c.primary, 'ellipse'),
          m.text(right ? dx + 0.14 : dx - 1.74, dy - 0.16, 1.6, 0.32, clip(label, 1.6), { ...small, bold: true, align: right ? 'left' : 'right', valign: 'middle' }),
        ];
      }),
      m.text(px0, top + ph + 0.06, pw, 0.34, clip(axis(p.x), pw), { ...small, bold: true, color: c.muted, align: 'center' }),
    ];
  },

  /** Column width shows each total; the stack inside shows its mix. */
  mekko(p, { c, m }, { x, y, w, h }) {
    const totals = p.labels.map((_, i) => p.segments.reduce((a, s) => a + s.values[i], 0));
    const sum = totals.reduce((a, b) => a + b, 0) || 1;
    const shown = totals.filter((total) => total > 0).length;
    const fills = [c.primary, c.accent, mix(c.primary, 0.5), mix(c.accent, 0.5)];
    const top = y + 0.32;
    const ph = h - 1.0;
    const usable = w - 0.04 * Math.max(0, shown - 1);
    let cx = x;
    const out = [];
    p.labels.forEach((label, i) => {
      if (!totals[i]) return;
      const cw = (totals[i] / sum) * usable;
      let cy = top;
      if (cw >= 0.45) out.push(m.text(cx, y, cw, 0.3, clip(show(totals[i]), cw), { ...small, bold: true, align: 'center' }));
      p.segments.forEach((s, k) => {
        const share = totals[i] ? s.values[i] / totals[i] : 0;
        const sh = share * ph;
        if (cw >= 0.02 && sh >= 0.02) out.push(m.rect(cx, cy, cw, sh, fills[k]));
        if (sh >= 0.3 && cw >= 0.6) out.push(m.text(cx, cy, cw, sh, `${Math.round(share * 100)}%`, { ...small, color: k < 2 ? WHITE : c.text, align: 'center', valign: 'middle' }));
        cy += sh;
      });
      if (cw >= 0.45) out.push(m.text(cx, top + ph + 0.03, cw, 0.3, clip(label, cw), { ...small, align: 'center' }));
      cx += cw + 0.04;
    });
    p.segments.forEach((s, k) => {
      const lw = w / p.segments.length;
      out.push(m.rect(x + k * lw, y + h - 0.2, 0.14, 0.14, fills[k]), m.text(x + k * lw + 0.18, y + h - 0.29, lw - 0.2, 0.3, clip(s.name, lw - 0.2), small));
    });
    return out;
  },
};

/** Where each panel goes inside the area left of the insights column. */
function arrange(panels, x, y, w, h) {
  const gap = 0.22;
  const out = [];
  let rest = panels;
  if (panels[0].kind === 'stats') {
    out.push({ p: panels[0], x, y, w, h: 0.95, bare: true });
    y += 0.95 + gap;
    h -= 0.95 + gap;
    rest = panels.slice(1);
  }
  const wide = (p) => p.kind === 'databars' || p.kind === 'grid';
  // A table needs the full width, so it goes on top.
  rest = [...rest.filter(wide), ...rest.filter((p) => !wide(p))];
  if (rest.length === 1) out.push({ p: rest[0], x, y, w, h });
  else if (rest.length === 2) {
    if (rest.some(wide) || rest.some((p) => p.kind === 'dumbbell')) {
      const first = wide(rest[0]) ? Math.min(h * 0.62, Math.max(h * 0.4, 0.8 + rest[0].rows.length * 0.45)) : (h - gap) / 2;
      out.push({ p: rest[0], x, y, w, h: first }, { p: rest[1], x, y: y + first + gap, w, h: h - first - gap });
    } else {
      const half = (w - gap) / 2;
      out.push({ p: rest[0], x, y, w: half, h }, { p: rest[1], x: x + half + gap, y, w: half, h });
    }
  } else if (rest.length >= 3) {
    const top = (h - gap) * 0.52;
    const half = (w - gap) / 2;
    out.push({ p: rest[0], x, y, w, h: top }, { p: rest[1], x, y: y + top + gap, w: half, h: h - top - gap }, { p: rest[2], x: x + half + gap, y: y + top + gap, w: half, h: h - top - gap });
  }
  return out;
}

export function exhibitPage(s, ctx) {
  const { c, m, x, y, w, h, advisory } = ctx;
  const side = advisory ? 3.46 : 3.35;
  const area = s.insights.length ? w - side - 0.25 : w;
  const out = [];
  for (const [i, slot] of arrange(s.panels, x, y, area, h).entries()) {
    let { y: py, h: ph } = slot;
    if (!slot.bare) {
      // Panel header: a numbered tab, a title and a thin rule.
      if (advisory) {
        out.push(m.rect(slot.x, py + 0.1, 0.04, 0.17, c.accent));
        out.push(m.text(slot.x + 0.09, py - 0.03, slot.w - 0.09, 0.38, clip(slot.p.title, slot.w - 0.09, 1, 13), { ...small, bold: true, color: c.primary, valign: 'middle' }));
      } else {
        out.push(m.rect(slot.x, py + 0.03, 0.26, 0.26, c.primary), m.text(slot.x, py + 0.01, 0.26, 0.3, String.fromCharCode(65 + i - (s.panels[0].kind === 'stats' ? 1 : 0)), { ...small, max: 12, bold: true, color: WHITE, align: 'center', valign: 'middle' }));
      out.push(m.text(slot.x + 0.34, py, slot.w - 0.34, 0.32, clip(slot.p.title, slot.w - 0.34, 1, 13), { ...small, bold: true, color: c.primary, valign: 'middle' }));
      }
      out.push(m.rect(slot.x, py + 0.35, slot.w, 0.02, mix(c.muted, 0.6)));
      py += 0.45;
      ph -= 0.45;
    }
    out.push(...draw[slot.p.kind](slot.p, ctx, { x: slot.x, y: py, w: slot.w, h: ph }));
  }
  if (!s.insights.length) return out;
  const sx = x + area + 0.25;
  if (advisory) {
    out.push(m.rect(sx, y, side, h, c.surface), m.rect(sx, y, side, 0.035, c.accent));
    out.push(m.text(sx + 0.14, y + 0.06, side - 0.28, 0.46, 'What it means', { max: 16, bold: true, color: c.primary, valign: 'middle' }));
  } else {
    out.push(m.rect(sx, y, side, h, c.surface), m.rect(sx, y, side, 0.5, c.primary));
    out.push(m.icon('bulb', sx + 0.14, y + 0.09, 0.32));
    out.push(m.text(sx + 0.55, y + 0.05, side - 0.65, 0.4, 'What it means', { max: 15, min: 14, bold: true, color: WHITE, valign: 'middle' }));
  }
  // Longer insights get more of the column.
  const weights = s.insights.map((t) => 45 + t.length);
  const total = weights.reduce((a, b) => a + b, 0);
  let iy = y + 0.65;
  s.insights.forEach((text, i) => {
    const row = Math.min(1.7, (weights[i] / total) * (h - 0.65));
    if (advisory) {
      out.push(m.rect(sx + 0.16, iy + 0.11, 0.085, 0.035, c.accent));
      out.push(m.text(sx + 0.32, iy, side - 0.48, row - 0.065, text, { max: 14, min: 12, fine: true }));
      if (i < s.insights.length - 1) out.push(m.rect(sx + 0.32, iy + row - 0.045, side - 0.49, 0.02, mix(c.muted, 0.76)));
      iy += row;
      return;
    }
    out.push(m.rect(sx + 0.14, iy + 0.04, 0.34, 0.34, i % 2 ? c.accent : c.primary, 'ellipse'));
    out.push(m.text(sx + 0.14, iy + 0.04, 0.34, 0.34, String(i + 1), { ...small, bold: true, color: WHITE, align: 'center', valign: 'middle' }));
    out.push(m.text(sx + 0.56, iy, side - 0.66, row - 0.1, clip(text, side - 0.55, Math.max(2, Math.floor(((row - 0.08) * 72) / 14.5)), 11.5), { max: 14, min: 12, fine: true }));
    if (i < s.insights.length - 1) out.push(m.rect(sx + 0.56, iy + row - 0.06, side - 0.7, 0.02, mix(c.muted, 0.7)));
    iy += row;
  });
  return out;
}
