// Plain facts worked out from the user's figures. Wording stays neutral: "highest" is not
// called "best", because for a loss or a cost it is not.
import { parseCell } from './numbers.js';

export const show = (n, unit = '') => `${Number(n.toFixed(2)).toLocaleString('en-US')}${unit}`;
const gapWords = (n, unit) => (unit === '%' ? `${show(n)} points` : show(n, unit));
const signed = (n, unit) => `${n > 0 ? '+' : ''}${gapWords(n, unit)}`;
const short = (label) => String(label).split(':')[0].trim();

/** Columns of a table (after the first) in which every cell is a figure of the same unit. */
export function numericColumns(rows) {
  const [head, ...body] = rows;
  return head.flatMap((name, index) => {
    if (!index || body.length < 2) return [];
    const cells = body.map((r) => parseCell(r[index] ?? ''));
    if (!cells.every(Boolean) || !cells.every((c) => c.suffix === cells[0].suffix && c.prefix === cells[0].prefix)) return [];
    const unit = cells[0].suffix === '%' || cells[0].suffix === 'x' ? cells[0].suffix : '';
    return [{ index, name, unit, prefix: cells[0].prefix, suffix: cells[0].suffix, values: cells.map((c) => c.value) }];
  });
}

export function seriesInsights(name, labels, values, unit = '', format = (value) => show(value, unit)) {
  if (values.length < 2) return [];
  const high = values.indexOf(Math.max(...values));
  const low = values.indexOf(Math.min(...values));
  const out = [];
  if (high !== low) {
    out.push(`${name}: highest ${short(labels[high])} (${format(values[high])}), lowest ${short(labels[low])} (${format(values[low])}), a gap of ${unit === '%' ? gapWords(values[high] - values[low], unit) : format(values[high] - values[low])}.`);
  }
  const negative = values.filter((v) => v < 0).length;
  if (negative === values.length) out.push(`${name}: all ${values.length} are below zero.`);
  else if (negative) out.push(`${name}: ${negative} of ${values.length} ${negative === 1 ? 'is' : 'are'} below zero.`);
  return out;
}

export function formatColumnValue(value, { prefix = '', suffix = '' }) {
  const spacer = suffix && !['%', 'x', 'k', 'K', 'M', 'B'].includes(suffix) ? ' ' : '';
  return `${value < 0 ? '-' : ''}${prefix}${show(Math.abs(value))}${spacer}${suffix}`;
}

export function tableInsights(rows) {
  const labels = rows.slice(1).map((r) => r[0]);
  const found = numericColumns(rows).map((col) => seriesInsights(col.name, labels, col.values, col.unit, (value) => formatColumnValue(value, col)));
  // The headline fact of each column first, then the secondary ones.
  // Cells such as "+1% (was -2%)" say whether each item moved up.
  const earlier = rows[0].slice(1).flatMap((name, k) => {
    const cells = rows.slice(1).map((r) => parseCell(r[k + 1] ?? '')).filter((c) => c && c.was !== null);
    if (cells.length < 2) return [];
    const higher = cells.filter((c) => c.value > c.was).length;
    return [`${name}: ${higher} of ${cells.length} with an earlier figure are higher than before.`];
  });
  return [...found.flatMap((f) => f.slice(0, 1)), ...earlier, ...found.flatMap((f) => f.slice(1))].slice(0, 6);
}

export function shiftInsights(labels, before, after, unit = '') {
  const moves = after.map((v, i) => v - before[i]);
  const higher = moves.filter((m) => m > 0).length;
  const all = labels.length === 2 ? 'Both are' : `All ${labels.length} are`;
  const out = [higher === labels.length ? `${all} higher than before.` : `${higher} of ${labels.length} are higher than before.`];
  const big = moves.reduce((best, m, i) => (Math.abs(m) > Math.abs(moves[best]) ? i : best), 0);
  out.push(`Largest move: ${short(labels[big])}, from ${show(before[big], unit)} to ${show(after[big], unit)} (${signed(moves[big], unit)}).`);
  const crossed = labels.filter((_, i) => before[i] < 0 && after[i] > 0).map(short);
  if (crossed.length) out.push(`${crossed.join(', ')} moved from below zero to above it.`);
  return out;
}
