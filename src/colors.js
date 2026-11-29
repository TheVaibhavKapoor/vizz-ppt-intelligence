/** Blends a #RRGGBB color toward white by amount (0 to 1). */
export function mix(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  return `#${[16, 8, 0].map((shift) => {
    const v = (n >> shift) & 255;
    return Math.round(v + (255 - v) * amount).toString(16).padStart(2, '0');
  }).join('')}`.toUpperCase();
}

/** Series colors for charts, all derived from the brand colors. */
export const chartColors = (c) => [c.primary, c.accent, mix(c.primary, 0.45), mix(c.accent, 0.5), c.muted, mix(c.primary, 0.7)];
