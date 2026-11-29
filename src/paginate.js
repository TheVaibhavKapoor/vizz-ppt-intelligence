// Splits crowded slides so that text can stay large instead of shrinking.

/** Equal pages of at most `size`, never ending on a page smaller than `min`. */
function chunk(list, size, min = 2) {
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  while (out.length > 1 && out.at(-1).length < min) out.at(-1).unshift(out.at(-2).pop());
  return out;
}

const longest = (list) => Math.max(0, ...list.map((x) => (typeof x === 'string' ? x.length : Object.values(x).join(' ').length)));
const pages = (s, key, parts) => parts.map((part, i) => ({ ...s, title: i ? `${s.title} (cont.)` : s.title, [key]: part }));

function tablePages(s) {
  const [head] = s.rows;
  // Wide tables are cut into column groups that each repeat the first column.
  const groups = head.length > 5
    ? chunk(head.map((_, k) => k).slice(1), 4, 2).map((g) => [0, ...g])
    : [head.map((_, k) => k)];
  return groups.flatMap((columns) => {
    const rows = s.rows.map((r) => columns.map((k) => r[k]));
    const body = rows.slice(1);
    const per = longest(body.flat()) > 45 ? 4 : 6;
    return (body.length ? chunk(body, per, 2) : [[]]).map((part) => ({ ...s, rows: [rows[0], ...part] }));
  }).map((page, i) => ({ ...page, title: i ? `${s.title} (cont.)` : s.title }));
}

export function paginate(s) {
  switch (s.type) {
    case 'bullets':
      return s.bullets.length > 6 ? pages(s, 'bullets', chunk(s.bullets, 6, 1)) : [s];
    case 'cards': {
      const n = longest(s.items);
      const per = n > 150 ? 3 : n > 70 ? 4 : 6;
      return s.items.length > per ? pages(s, 'items', chunk(s.items, per, 1)) : [s];
    }
    case 'timeline': {
      const n = longest(s.events);
      const per = n > 70 ? 4 : n > 34 ? 6 : 8;
      return s.events.length > per ? pages(s, 'events', chunk(s.events, per)) : [s];
    }
    case 'process': {
      const n = longest(s.steps);
      const per = n > 90 ? 3 : n > 45 ? 4 : 5;
      if (s.steps.length <= per) return [s];
      let start = 0;
      return pages(s, 'steps', chunk(s.steps, per)).map((page) => {
        const numbered = { ...page, start };
        start += page.steps.length;
        return numbered;
      });
    }
    case 'table':
      return tablePages(s);
    default:
      return [s];
  }
}
