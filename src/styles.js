// Colors and presentation styles are separate choices. A style decides how slides look and
// how the story is ordered; it never adds facts or figures.
//
// The strategy styles follow structural habits seen in publicly posted consulting decks
// (see docs/STYLES.md). They are original designs and are not any firm's template.
import { color as hex } from './schema.js';
import { mix } from './colors.js';
import { httpError } from './errors.js';

const palette = (id, name, primary, accent, text = '#1A1F2B', surface) => ({
  id, name,
  colors: { background: '#FFFFFF', text, muted: '#6B7280', primary, accent, surface: surface ?? mix(primary, 0.93) },
});

export const DEFAULT_STYLE = 'advisory';
export const DEFAULT_PALETTE = 'oxblood';

export const PALETTES = [
  palette(DEFAULT_PALETTE, 'Oxblood', '#512636', '#A83F52', '#232228', '#F5F1EF'),
  palette('navy', 'Navy', '#0B2A5B', '#1F7AE0', '#14213D'),
  palette('teal', 'Teal', '#05575F', '#0E9AA7', '#12303A'),
  palette('green', 'Forest', '#0F5B44', '#37A372', '#1C2B24'),
  palette('violet', 'Violet', '#3C1A78', '#9B3DF0', '#1D1531'),
  palette('crimson', 'Crimson', '#2B2B2B', '#C8102E'),
  palette('orange', 'Amber', '#3A2A1A', '#E8710A'),
  palette('slate', 'Slate', '#33414F', '#5B8DB8'),
  palette('mono', 'Mono', '#161616', '#E4572E', '#161616'),
];

const style = (id, group, name, description, header, fonts, look, workflow) => ({
  id, group, name, description, header, headingFont: fonts[0], bodyFont: fonts[1], look, workflow,
});

export const DECK_STYLES = [
  style(DEFAULT_STYLE, 'Strategy', 'Advisory brief', 'Takeaway headlines, compact exhibits and a dedicated findings column.', 'rule', ['Arial', 'Arial'], { advisory: true, icons: false, stats: false }, { headlines: true, noAgenda: true }),
  style('storyline', 'Strategy', 'Answer-first storyline', 'Each title states the conclusion, with the topic above it. Dense, calm, source-led.', 'rule', ['Georgia', 'Arial'], { icons: false }, { headlines: true }),
  style('datafirst', 'Strategy', 'Data-first', 'Grey charts with one highlight, headline titles, detail tables in an appendix.', 'plain', ['Arial', 'Arial'], { icons: false, greyBars: true }, { headlines: true, appendix: true }),
  style('chartled', 'Strategy', 'One chart, one message', 'A single large exhibit per slide with the point underneath. Tables go to an appendix.', 'bar', ['Calibri', 'Calibri'], { icons: false, stats: false }, { appendix: true }),
  style('roadmap', 'Strategy', 'Advisory roadmap', 'Contents, section dividers, a findings table and a clear way forward.', 'bar', ['Arial', 'Arial'], { divider: 'block' }, { findings: true, dividers: true }),
  style('transformation', 'Strategy', 'Bold transformation', 'Large numbered section breaks, big figures and confident color.', 'plain', ['Arial', 'Arial'], { divider: 'numbered' }, { dividers: true }),
  style('board', 'Business', 'Board review', 'Executive summary, agenda and dashboards.', 'rule', ['Georgia', 'Calibri'], {}, {}),
  style('marketing', 'Business', 'Marketing story', 'Solid headers, icons and a divider before each theme.', 'band', ['Arial', 'Arial'], { divider: 'block' }, { dividers: true }),
  style('pitch', 'Business', 'Sales pitch', 'Short and direct, without an agenda.', 'band', ['Calibri', 'Calibri'], {}, { noAgenda: true }),
  style('project', 'Business', 'Project update', 'Plans and next steps come first.', 'bar', ['Calibri', 'Calibri'], {}, { plansFirst: true }),
];

const findStyle = (id) => {
  const found = DECK_STYLES.find((s) => s.id === id);
  if (!found) throw httpError(400, `Unknown presentation style "${id}"`);
  return found;
};

/** A palette id, or {primary, accent} for the user's own colors. */
function findColors(choice) {
  if (typeof choice === 'string') {
    const found = PALETTES.find((p) => p.id === choice);
    if (found) return { key: found.id, colors: found.colors };
  } else if (hex(choice?.primary, null) && hex(choice?.accent, null)) {
    const primary = choice.primary.toUpperCase();
    const accent = choice.accent.toUpperCase();
    return { key: `${primary.slice(1)}-${accent.slice(1)}`, colors: palette('own', 'Own', primary, accent).colors };
  }
  throw httpError(400, 'Unknown color. Pick a listed color or give two colors like #1A2B3C');
}

export function composeTemplate({ color, deckStyle = DEFAULT_STYLE, brand } = {}) {
  const chosen = findStyle(deckStyle);
  const picked = color || !brand ? findColors(color || DEFAULT_PALETTE) : null;
  return {
    id: brand ? brand.id : `${chosen.id}--${picked.key}`,
    name: chosen.name,
    description: chosen.description,
    style: chosen.header,
    colors: picked ? picked.colors : brand.colors,
    headingFont: brand?.headingFont ?? chosen.headingFont,
    bodyFont: brand?.bodyFont ?? chosen.bodyFont,
    footer: brand?.footer ?? '',
    logo: brand?.logo ?? '',
    logoRatio: brand?.logoRatio ?? 1,
    look: chosen.look,
  };
}

/** Rebuilds a combined template from the id saved on a deck, such as "storyline--navy". */
export function templateFromId(id) {
  const [deckStyle, key] = String(id).split('--');
  if (!key || !DECK_STYLES.some((s) => s.id === deckStyle)) return null;
  const own = key.match(/^([0-9A-F]{6})-([0-9A-F]{6})$/);
  return composeTemplate({ deckStyle, color: own ? { primary: `#${own[1]}`, accent: `#${own[2]}` } : key });
}

const FRAME = new Set(['title', 'section', 'closing', 'agenda']);
const topicOf = (title) => title.replace(/(?:: (?:detail|in short|what it means|before and after))?(?: \(cont\.\))?$|: [^:]* before and after$/, '');
const isSummary = (s) => s.title.startsWith('Executive summary');
const isContent = (s) => !FRAME.has(s.type) && !isSummary(s);

/** Reorders and reframes a checked slide description to suit a presentation style. */
export function applyStyle(spec, deckStyle) {
  const flow = findStyle(deckStyle).workflow;
  let slides = spec.slides.map((s) => ({ ...s, topic: topicOf(s.title) }));

  if (flow.noAgenda) slides = slides.filter((s) => s.type !== 'agenda');

  if (flow.plansFirst) {
    const plans = slides.filter((s) => s.type === 'process' || s.type === 'timeline');
    const rest = slides.filter((s) => !plans.includes(s));
    const at = rest.findIndex(isContent);
    if (at !== -1) slides = [...rest.slice(0, at), ...plans, ...rest.slice(at)];
  }

  if (flow.findings) {
    slides = slides.map((s) => (isSummary(s) && s.type === 'cards'
      ? { type: 'table', title: 'Summary of findings', topic: 'Summary of findings', rows: [['Area', 'Finding'], ...s.items.map((i) => [i.title, i.detail])] }
      : s));
  }

  if (flow.appendix && slides.some((s) => isContent(s) && s.type !== 'table')) {
    const tables = slides.filter((s) => s.type === 'table');
    if (tables.length) {
      const rest = slides.filter((s) => s.type !== 'table');
      const end = rest.at(-1)?.type === 'closing' ? rest.length - 1 : rest.length;
      slides = [...rest.slice(0, end), ...rest.slice(end), { type: 'section', title: 'Appendix', topic: 'Appendix' }, ...tables];
    }
  }

  if (flow.headlines) {
    slides = slides.map((s) => {
      if (!isContent(s) || !s.takeaway || s.takeaway.length > 110) return s;
      const { takeaway, ...rest } = s;
      return { ...rest, title: takeaway, kicker: s.topic };
    });
  }

  if (flow.dividers) {
    const out = [];
    let last = '';
    let number = 0;
    for (const s of slides) {
      if (isContent(s) && s.title !== 'Summary of findings' && s.topic !== last) {
        number += 1;
        out.push({ type: 'section', title: s.topic, number });
        last = s.topic;
      }
      out.push(s);
    }
    slides = out;
  }

  return { ...spec, slides: slides.slice(0, 60).map(({ topic, ...s }) => s) };
}

/** What the style and color pickers need. */
export function describeStyles() {
  return {
    palettes: PALETTES.map(({ id, name, colors }) => ({ id, name, primary: colors.primary, accent: colors.accent })),
    styles: DECK_STYLES.map(({ id, group, name, description }) => ({ id, group, name, description })),
  };
}
