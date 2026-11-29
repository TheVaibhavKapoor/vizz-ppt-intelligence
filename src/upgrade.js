/** "Label: detail", a short phrase as a heading, or a long sentence shown whole. */
export function toCard(text) {
  const pair = text.match(/^([^:]{2,60}):\s+(.+)$/);
  if (pair) return { title: pair[1].trim(), detail: pair[2].trim().replace(/^./, (c) => c.toUpperCase()) };
  if (text.length <= 60) return { title: text.replace(/[.;]$/, ''), detail: '' };
  return { title: '', detail: text };
}

/** Replaces bullet slides, wherever they came from, with card graphics. */
export function upgradeSpec(spec) {
  return {
    ...spec,
    slides: spec.slides.map((s) => {
      if (s.type !== 'bullets' || s.bullets.length < 2) return s;
      const { bullets, type, ...rest } = s;
      return { ...rest, type: 'cards', items: bullets.map(toCard) };
    }),
  };
}
