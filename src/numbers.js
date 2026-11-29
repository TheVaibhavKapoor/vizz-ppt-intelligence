const NUMBER = String.raw`[+-]?\s*(?:₹|\$|€|£|Rs\.?|INR|USD)?\s*[+-]?(?:\d[\d,]*(?:\.\d+)?|\.\d+)\s*(?:%|x|k|K|M|mn|Mn|B|bn|Bn|Cr|cr|crore|L|lakh|lakhs)?`;

/** A single figure such as "$4.2M", "-3.5%" or "₹ 12 Cr". */
export function parseNumber(text) {
  const m = String(text).trim().match(/^([+-])?\s*(₹|\$|€|£|Rs\.?|INR|USD)?\s*([+-])?(\d[\d,]*(?:\.\d+)?|\.\d+)\s*(%|x|k|K|M|mn|Mn|B|bn|Bn|Cr|cr|crore|L|lakh|lakhs)?$/);
  if (!m) return null;
  const sign = m[1] === '-' || m[3] === '-' ? -1 : 1;
  return { value: sign * Number(m[4].replace(/,/g, '')), prefix: m[2] ?? '', suffix: m[5] ?? '' };
}

const CELL = new RegExp(String.raw`^(?:(?:about|approx\.?|around|nearly|~)\s*)?(${NUMBER})(?:\s*\(([^()]*)\))?(?:\s+(?:a year|per year|p\.?a\.?|points?|pts))?\.?$`, 'i');

/** A table cell: a figure that may carry a note, such as "+1.4% (was -0.8%)" or "about 1%". */
export function parseCell(text) {
  const m = String(text).trim().match(CELL);
  const number = m && parseNumber(m[1].trim());
  if (!number) return null;
  const before = m[2]?.match(/^was\s+(.+)$/i);
  return { ...number, was: before ? parseNumber(before[1])?.value ?? null : null };
}
