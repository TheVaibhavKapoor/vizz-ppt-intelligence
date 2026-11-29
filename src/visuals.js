import { mix, chartColors } from './colors.js';
import { pickIcon } from '../public/icons.js';

// Infographic layouts. Each receives the slide and the free area {x, y, w, h} in inches
// and returns native, editable elements.

const WHITE = '#FFFFFF';
const centered = { align: 'center', valign: 'middle' };
const iconFor = (item, i) => pickIcon(`${item.title ?? ''} ${item.detail ?? ''} ${item.label ?? ''}`, i);

/** Rows and columns for n equal tiles. */
function tiles(n, box, gap = 0.25) {
  const cols = n <= 3 ? n : n === 4 ? 2 : 3;
  const rows = Math.ceil(n / cols);
  const w = (box.w - gap * (cols - 1)) / cols;
  const h = (box.h - gap * (rows - 1)) / rows;
  return { w, h, at: (i) => ({ x: box.x + (i % cols) * (w + gap), y: box.y + Math.floor(i / cols) * (h + gap) }) };
}

export const visuals = {
  agenda(s, { c, m, x, y, w, h }) {
    const cols = s.items.length > 4 ? 2 : 1;
    const rows = Math.ceil(s.items.length / cols);
    const cw = (w - 0.4 * (cols - 1)) / cols;
    const rh = Math.min(1.15, (h - 0.15 * (rows - 1)) / rows);
    return s.items.flatMap((item, i) => {
      const ix = x + Math.floor(i / rows) * (cw + 0.4);
      const iy = y + (i % rows) * (rh + 0.15);
      const tone = i % 2 ? c.accent : c.primary;
      return [
        m.rect(ix, iy, cw, rh, c.surface, 'roundRect'),
        m.rect(ix, iy, 0.95, rh, tone, 'roundRect'),
        m.text(ix, iy, 0.95, rh, String(i + 1).padStart(2, '0'), { max: 24, bold: true, color: WHITE, ...centered }),
        m.text(ix + 1.15, iy, cw - 2.1, rh, item, { max: 22, bold: true, valign: 'middle' }),
        m.icon(pickIcon(item, i), ix + cw - 0.75, iy + rh / 2 - 0.27, 0.54, tone),
      ];
    });
  },

  cards(s, { c, m, x, y, w, h }) {
    const t = tiles(s.items.length, { x, y, w, h });
    const tall = t.h > 2.6;
    return s.items.flatMap((item, i) => {
      const { x: cx, y: cy } = t.at(i);
      const tone = i % 2 ? c.accent : c.primary;
      const frame = [m.rect(cx, cy, t.w, t.h, c.surface, 'roundRect'), m.rect(cx + 0.2, cy, t.w - 0.4, 0.09, tone)];
      const name = iconFor(item, i);
      if (tall) {
        // A large icon, then the words filling the rest of the card.
        const disc = m.disc(name, cx + t.w / 2 - 0.6, cy + 0.35, 1.2, tone);
        const top = cy + 1.75;
        if (!item.title) return [...frame, ...disc, m.text(cx + 0.25, top, t.w - 0.5, cy + t.h - top - 0.2, item.detail, { max: 24, min: 14, ...centered })];
        const headH = item.detail ? 0.9 : cy + t.h - top - 0.2;
        return [
          ...frame, ...disc,
          m.text(cx + 0.2, top, t.w - 0.4, headH, item.title, { max: 26, min: 14, bold: true, color: c.primary, ...centered }),
          ...(item.detail ? [m.text(cx + 0.25, top + 1.0, t.w - 0.5, cy + t.h - top - 1.15, item.detail, { max: 20, min: 14, align: 'center' })] : []),
        ];
      }
      const disc = m.disc(name, cx + 0.2, cy + (item.title && item.detail ? 0.25 : t.h / 2 - 0.42), 0.84, tone);
      const tx = cx + 1.25;
      const tw = t.w - 1.4;
      if (!item.title) return [...frame, ...disc, m.text(tx, cy + 0.15, tw, t.h - 0.25, item.detail, { max: 22, min: 14, valign: 'middle' })];
      if (!item.detail) return [...frame, ...disc, m.text(tx, cy + 0.15, tw, t.h - 0.25, item.title, { max: 24, min: 14, bold: true, color: c.primary, valign: 'middle' })];
      return [
        ...frame, ...disc,
        m.text(tx, cy + 0.2, tw, 0.9, item.title, { max: 22, min: 14, bold: true, color: c.primary, valign: 'middle' }),
        m.text(cx + 0.2, cy + 1.2, t.w - 0.4, t.h - 1.3, item.detail, { max: 20 }),
      ];
    });
  },

  timeline(s, { c, m, x, y, w, h }) {
    const slot = w / s.events.length;
    const line = y + h / 2;
    const cardH = h / 2 - 0.6;
    return [
      m.rect(x, line - 0.04, w, 0.08, mix(c.primary, 0.6)),
      ...s.events.flatMap((event, i) => {
        const mid = x + slot * (i + 0.5);
        const up = i % 2 === 0;
        const cy = up ? line - 0.55 - cardH : line + 0.55;
        const tone = up ? c.primary : c.accent;
        return [
          m.rect(mid - 0.02, up ? line - 0.55 : line, 0.04, 0.55, tone),
          ...m.disc(pickIcon(event.detail, i), mid - 0.34, line - 0.34, 0.68, tone),
          m.rect(x + slot * i + 0.05, cy, slot - 0.1, cardH, c.surface, 'roundRect'),
          m.text(x + slot * i + 0.08, cy + 0.08, slot - 0.16, 0.6, event.label, { max: 24, min: 14, bold: true, color: tone, ...centered }),
          ...(event.detail ? [m.text(x + slot * i + 0.08, cy + 0.75, slot - 0.16, cardH - 0.83, event.detail, { max: 18, min: 14, align: 'center' })] : []),
        ];
      }),
    ];
  },

  funnel(s, { c, m, x, y, w, h }) {
    const n = s.stages.length;
    const rh = (h - 0.12 * (n - 1)) / n;
    const widest = w * 0.62;
    return s.stages.flatMap((stage, i) => {
      const bw = widest * (1 - (i / n) * 0.65);
      const bx = x + (widest - bw) / 2;
      const by = y + i * (rh + 0.12);
      const fill = mix(c.primary, (i / n) * 0.45);
      const disc = Math.min(0.7, rh - 0.12);
      return [
        m.rect(bx, by, bw, rh, fill, 'roundRect'),
        m.text(bx, by, bw, rh, stage.value || stage.label, { max: 30, bold: true, color: WHITE, ...centered }),
        m.rect(x + widest + 0.3, by, w - widest - 0.3, rh, c.surface, 'roundRect'),
        ...m.disc(pickIcon(stage.label, i), x + widest + 0.45, by + rh / 2 - disc / 2, disc, c.accent),
        m.text(x + widest + 1.35, by, w - widest - 1.5, rh, stage.value ? stage.label : '', { max: 22, bold: true, color: c.primary, valign: 'middle' }),
      ];
    });
  },

  pyramid(s, { c, m, x, y, w, h }) {
    const n = s.levels.length;
    const rh = (h - 0.1 * (n - 1)) / n;
    const base = w * 0.55;
    return s.levels.flatMap((level, i) => {
      const bw = base * (0.4 + 0.6 * (i / Math.max(1, n - 1)));
      const bx = x + (base - bw) / 2;
      const ly = y + i * (rh + 0.1);
      const disc = Math.min(0.7, rh - 0.1);
      return [
        m.rect(bx, ly, bw, rh, mix(c.primary, (i / n) * 0.5), 'roundRect'),
        m.text(bx + 0.05, ly, bw - 0.1, rh, level.title || level.detail, { max: 22, bold: true, color: WHITE, ...centered }),
        m.rect(x + base + 0.2, ly + rh / 2 - 0.02, 0.35, 0.04, c.accent),
        ...m.disc(iconFor(level, i), x + base + 0.65, ly + rh / 2 - disc / 2, disc, c.accent),
        ...(level.title && level.detail ? [m.text(x + base + 1.55, ly, w - base - 1.55, rh, level.detail, { max: 18, valign: 'middle' })] : []),
      ];
    });
  },

  cycle(s, { c, m, x, y, w, h }) {
    const n = s.steps.length;
    const detailed = s.steps.some((step) => step.title && step.detail);
    const nodeW = 3.7;
    const nodeH = Math.min(detailed ? 1.5 : 1.2, h / (detailed ? 2.9 : 3.5));
    const cx = x + w / 2;
    const cy = y + h / 2;
    const rx = w / 2 - nodeW / 2;
    const ry = h / 2 - nodeH / 2;
    const ring = Math.min(h - nodeH, w * 0.4);
    return [
      m.rect(cx - ring / 2, cy - ring / 2, ring, ring, mix(c.accent, 0.55), 'ellipse'),
      m.rect(cx - ring / 2 + 0.16, cy - ring / 2 + 0.16, ring - 0.32, ring - 0.32, c.background, 'ellipse'),
      m.icon('loop', cx - 0.65, cy - 0.65, 1.3, c.accent),
      ...s.steps.flatMap((step, i) => {
        const angle = -Math.PI / 2 + (i / n) * Math.PI * 2;
        const nx = cx + rx * Math.cos(angle) - nodeW / 2;
        const ny = cy + ry * Math.sin(angle) - nodeH / 2;
        const label = step.title || step.detail;
        const detail = step.title ? step.detail : '';
        return [
          m.rect(nx, ny, nodeW, nodeH, c.surface, 'roundRect'),
          ...m.disc(iconFor(step, i), nx + 0.12, ny + nodeH / 2 - 0.35, 0.7, i % 2 ? c.accent : c.primary),
          m.text(nx + 0.95, ny, nodeW - 1.0, detail ? nodeH * 0.42 : nodeH, label, { max: 19, min: 14, bold: true, color: c.primary, valign: 'middle' }),
          ...(detail ? [m.text(nx + 0.95, ny + nodeH * 0.42, nodeW - 1.0, nodeH * 0.56, detail, { max: 14 })] : []),
        ];
      }),
    ];
  },

  rings(s, { c, m, font, x, y, w, h }) {
    const slot = w / s.metrics.length;
    const size = Math.min(slot - 0.3, h - 1.25);
    return s.metrics.flatMap((metric, i) => {
      const rx = x + slot * i + (slot - size) / 2;
      const tone = i % 2 ? c.accent : c.primary;
      return [
        {
          type: 'chart', x: rx, y, w: size, h: size, chartType: 'doughnut', plain: true, categories: ['Value', 'Rest'],
          series: [{ name: metric.label || 'Value', values: [metric.value, 100 - metric.value] }],
          colors: [tone, mix(c.muted, 0.75)], font, color: c.text,
        },
        m.icon(pickIcon(metric.label, i), rx + size / 2 - size * 0.09, y + size * 0.24, size * 0.18, tone),
        m.text(rx + size * 0.18, y + size * 0.44, size * 0.64, size * 0.3, `${metric.value}%`, { max: 40, min: 14, heading: true, bold: true, color: tone, ...centered }),
        m.rect(x + slot * i + 0.15, y + size + 0.2, slot - 0.3, h - size - 0.25, c.surface, 'roundRect'),
        m.text(x + slot * i + 0.2, y + size + 0.2, slot - 0.4, h - size - 0.25, metric.label, { max: 20, bold: true, ...centered }),
      ];
    });
  },

  waterfall(s, { c, m, x, y, w, h }) {
    let running = 0;
    const bars = s.items.map((item, i) => {
      const from = i === 0 ? 0 : running;
      running = i === 0 ? item.value : running + item.value;
      return { label: item.label, from, to: running, shown: item.value, kind: i === 0 ? 'total' : item.value < 0 ? 'down' : 'up' };
    });
    bars.push({ label: 'Total', from: 0, to: running, shown: running, kind: 'total' });
    const points = bars.flatMap((b) => [b.from, b.to]);
    const max = Math.max(0, ...points);
    const min = Math.min(0, ...points);
    const top = y + 0.45;
    const base = y + h - 1.15;
    const py = (v) => base - ((v - min) / (max - min || 1)) * (base - top);
    const slot = w / bars.length;
    const fills = { total: c.primary, up: '#2E8B57', down: '#C0392B' };
    const marks = { total: 'bars', up: 'up', down: 'down' };
    const label = (b) => `${b.kind === 'up' ? '+' : ''}${Number(b.shown.toFixed(2)).toLocaleString('en-US')}${s.unit}`;
    return [
      m.rect(x, py(0) - 0.01, w, 0.025, mix(c.muted, 0.5)),
      ...bars.flatMap((b, i) => {
        const bx = x + slot * i + slot * 0.18;
        const hi = py(Math.max(b.from, b.to));
        const height = Math.max(0.03, py(Math.min(b.from, b.to)) - hi);
        const disc = Math.min(0.5, slot * 0.5);
        return [
          m.rect(bx, hi, slot * 0.64, height, fills[b.kind]),
          m.text(x + slot * i, hi - 0.4, slot, 0.38, label(b), { max: 18, min: 14, bold: true, align: 'center', valign: 'bottom' }),
          ...m.disc(marks[b.kind], x + slot * i + slot / 2 - disc / 2, y + h - 1.0, disc, fills[b.kind]),
          m.text(x + slot * i + 0.03, y + h - 0.45, slot - 0.06, 0.45, b.label, { max: 16, bold: true, align: 'center' }),
        ];
      }),
    ];
  },

  dashboard(s, { c, m, font, series, x, y, w, h }) {
    const side = 4.3;
    const rh = (h - 0.15 * (s.metrics.length - 1)) / s.metrics.length;
    return [
      ...s.metrics.flatMap((k, i) => {
        const ky = y + i * (rh + 0.15);
        const valueH = rh * 0.52;
        const tone = i % 2 ? c.accent : c.primary;
        const disc = Math.min(0.75, rh - 0.2);
        return [
          m.rect(x, ky, side, rh, c.surface, 'roundRect'),
          ...m.disc(pickIcon(k.label, i), x + 0.15, ky + rh / 2 - disc / 2, disc, tone),
          m.text(x + 1.05, ky + 0.02, side - 1.15, valueH, k.value, { max: 34, min: 14, heading: true, bold: true, color: c.primary, valign: 'middle' }),
          m.text(x + 1.05, ky + 0.02 + valueH, side - 1.15, rh - valueH - 0.04, k.label, { max: 16, color: c.text }),
        ];
      }),
      m.rect(x + side + 0.25, y, w - side - 0.25, h, c.surface, 'roundRect'),
      {
        type: 'chart', x: x + side + 0.35, y: y + 0.08, w: w - side - 0.45, h: h - 0.16, chartType: s.chartType, categories: s.categories,
        series: s.series, colors: series ?? chartColors(c), font, color: c.text, ...(s.unit ? { unit: s.unit } : {}),
      },
    ];
  },
};
