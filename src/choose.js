import { validateSpec } from './schema.js';
import { compileDeck } from './compile.js';
import { composeTemplate, applyStyle } from './styles.js';
import { composeSpec } from './compose.js';

/** Picks the template for a request: color and style, a saved brand, or an older template id. */
export async function chooseTemplate(store, { color, deckStyle, brandId, templateId } = {}) {
  if (!color && !deckStyle && !brandId) return store.getTemplate(templateId || 'strategy-navy');
  const brand = brandId ? await store.getTemplate(brandId) : undefined;
  return composeTemplate({ color, deckStyle: deckStyle || 'board', brand });
}

/** Turns a slide description into a positioned deck in the chosen style. */
export async function buildDeck(store, spec, choice = {}) {
  const template = await chooseTemplate(store, choice);
  const checked = validateSpec(spec);
  // A deck saved with a combined template keeps its style when it is rebuilt.
  const style = choice.deckStyle || (template.look ? String(template.id).split('--')[0] : '');
  const arranged = style && !template.id.startsWith('custom-') ? validateSpec(applyStyle(checked, style)) : choice.deckStyle ? validateSpec(applyStyle(checked, choice.deckStyle)) : checked;
  // Figures are combined into dense exhibit pages with insights beside them.
  return compileDeck(validateSpec(composeSpec(arranged)), template);
}
