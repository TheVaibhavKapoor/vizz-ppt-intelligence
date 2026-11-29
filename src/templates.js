import { color, IMAGE_DATA } from './schema.js';

const palette = (background, text, muted, primary, accent, surface) => ({ background, text, muted, primary, accent, surface });
const t = (id, name, description, style, colors, headingFont, bodyFont) => ({ id, name, description, style, colors, headingFont, bodyFont, footer: '' });

// Original designs in common presentation genres. No third-party brands or copied decks.
export const TEMPLATES = [
  t('strategy-navy', 'Strategy Navy', 'Headline-led consulting style with a serif title and a thin rule.', 'rule', palette('#FFFFFF', '#14213D', '#6B7280', '#0B2A5B', '#1F7AE0', '#F1F4F9'), 'Georgia', 'Calibri'),
  t('strategy-green', 'Strategy Green', 'Boardroom style with a left accent bar and calm greens.', 'bar', palette('#FFFFFF', '#1C2B24', '#66756D', '#0F5B44', '#37A372', '#EFF5F2'), 'Calibri', 'Calibri'),
  t('bold-violet', 'Bold Violet', 'Solid header band for transformation and pitch decks.', 'band', palette('#FFFFFF', '#1D1531', '#6E6684', '#3C1A78', '#9B3DF0', '#F4F0FB'), 'Arial', 'Arial'),
  t('mono', 'Mono', 'Quiet black and white with one warm accent.', 'plain', palette('#FAFAF8', '#161616', '#707070', '#161616', '#E4572E', '#EFEEEA'), 'Arial', 'Arial'),
];

export const STYLES = ['rule', 'bar', 'band', 'plain'];

export function validateTemplate(raw) {
  const name = String(raw?.name ?? '').trim().slice(0, 60);
  if (!name) throw new Error('Template name is required');
  const base = TEMPLATES[0].colors;
  const colors = {};
  for (const key of Object.keys(base)) {
    const given = raw.colors?.[key];
    if (given !== undefined && color(given, null) === null) throw new Error(`Color "${key}" must look like #1A2B3C`);
    colors[key] = color(given, base[key]);
  }
  const fontName = (v) => String(v ?? '').replace(/[^\w \-]/g, '').slice(0, 40) || 'Calibri';
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'brand';
  return {
    id: /^custom-[a-z0-9-]+$/.test(raw.id ?? '') ? raw.id : `custom-${slug}`,
    name,
    description: 'Your brand template',
    style: STYLES.includes(raw.style) ? raw.style : 'rule',
    colors,
    headingFont: fontName(raw.headingFont),
    bodyFont: fontName(raw.bodyFont),
    footer: String(raw.footer ?? '').slice(0, 80),
    logo: typeof raw.logo === 'string' && IMAGE_DATA.test(raw.logo) ? raw.logo : '',
    logoRatio: Number(raw.logoRatio) > 0 ? Math.min(10, Math.max(0.1, Number(raw.logoRatio))) : 1,
  };
}
