// Original icons drawn as filled polygons on a 24 x 24 grid, so they stay editable
// vector shapes in PowerPoint and scale cleanly in the browser.

const r = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const arc = (cx, cy, radius, from, to, steps) => Array.from({ length: steps + 1 }, (_, i) => {
  const a = ((from + ((to - from) * i) / steps) * Math.PI) / 180;
  return [Math.round((cx + radius * Math.cos(a)) * 100) / 100, Math.round((cy + radius * Math.sin(a)) * 100) / 100];
});
const circle = (cx, cy, radius) => arc(cx, cy, radius, 0, 337.5, 15);
/** A band between two radii; a full ring is drawn as two halves so the hole stays open. */
const band = (cx, cy, outer, inner, from, to) => [...arc(cx, cy, outer, from, to, 12), ...arc(cx, cy, inner, to, from, 12)];
const ring = (cx, cy, outer, inner) => [band(cx, cy, outer, inner, 0, 180), band(cx, cy, outer, inner, 180, 360)];
const star = (cx, cy, outer, inner) => Array.from({ length: 10 }, (_, i) => arc(cx, cy, i % 2 ? inner : outer, -90 + i * 36, -90 + i * 36, 1)[0]);

export const ICONS = {
  up: [[[2, 17], [9, 10], [13, 14], [18, 9], [15, 6], [23, 5], [22, 13], [20, 11], [13, 18], [9, 14], [4, 19]]],
  down: [[[2, 7], [9, 14], [13, 10], [18, 15], [15, 18], [23, 19], [22, 11], [20, 13], [13, 6], [9, 10], [4, 5]]],
  bars: [r(3, 13, 4, 8), r(10, 8, 4, 13), r(17, 3, 4, 18)],
  money: [...ring(12, 12, 11, 8.5), r(7.5, 7, 9, 1.8), r(7.5, 10.2, 9, 1.8), [[9, 12], [12, 12], [16, 17.5], [13.5, 17.5]]],
  target: [...ring(12, 12, 11, 8.5), ...ring(12, 12, 6, 3.8), circle(12, 12, 1.8)],
  people: [circle(8, 7, 3.5), [[2, 21], [2, 16], [4.5, 12.5], [11.5, 12.5], [14, 16], [14, 21]], circle(17, 8, 2.8), [[15.5, 21], [15.5, 15], [14.5, 13], [20, 13], [22, 16], [22, 21]]],
  clock: [...ring(12, 12, 11, 8.8), r(11, 6, 2, 7), r(11, 11, 6, 2)],
  check: [[[2, 13], [5, 10], [9, 14], [19, 4], [22, 7], [9, 20]]],
  warning: [[[12, 2], [23, 21], [1, 21], [3.8, 19], [20.2, 19], [13, 6.6], [13, 14], [11, 14], [11, 6.6], [3.8, 19], [1, 21]], r(11, 15.5, 2, 2.2)],
  gear: [...ring(12, 12, 7.5, 3.5), r(10.5, 1, 3, 4), r(10.5, 19, 3, 4), r(1, 10.5, 4, 3), r(19, 10.5, 4, 3), [[3.5, 5.6], [5.6, 3.5], [8, 6], [6, 8]], [[18.4, 3.5], [20.5, 5.6], [18, 8], [16, 6]], [[3.5, 18.4], [6, 16], [8, 18], [5.6, 20.5]], [[18, 16], [20.5, 18.4], [18.4, 20.5], [16, 18]]],
  shield: [[[12, 1], [22, 5], [21, 14], [17, 19.5], [12, 23], [7, 19.5], [3, 14], [2, 5]]],
  bulb: [circle(12, 9, 7.5), r(8.5, 17.5, 7, 2), r(9.5, 20.5, 5, 2)],
  calendar: [r(3, 4, 18, 4), r(6, 1.5, 2.5, 2.5), r(15.5, 1.5, 2.5, 2.5), r(3, 10, 5, 4), r(9.5, 10, 5, 4), r(16, 10, 5, 4), r(3, 16, 5, 5), r(9.5, 16, 5, 5), r(16, 16, 5, 5)],
  factory: [[[2, 22], [2, 10], [8, 14], [8, 10], [14, 14], [14, 10], [17, 12], [17, 2], [22, 2], [22, 22]]],
  flag: [r(3, 2, 2.2, 20), [[5.2, 3], [21, 3], [17, 8], [21, 13], [5.2, 13]]],
  search: [...ring(10, 10, 8.5, 5.8), [[14.5, 17], [17, 14.5], [23, 20.5], [20.5, 23]]],
  star: [star(12, 12.5, 11.5, 4.8)],
  bolt: [[[13.5, 1], [3, 14], [10.5, 14], [9.5, 23], [21, 9.5], [13, 9.5]]],
  document: [[[4, 1], [15, 1], [20, 6], [20, 23], [4, 23], [4, 19], [17, 19], [17, 17], [7, 17], [7, 14], [17, 14], [17, 12], [7, 12], [7, 9], [14, 9], [14, 4], [4, 4]], r(4, 4, 3, 15)],
  loop: [band(12, 12, 10.5, 7.5, 200, 340), [[17.5, 9.5], [23, 4.5], [23, 12]], band(12, 12, 10.5, 7.5, 20, 160), [[6.5, 14.5], [1, 19.5], [1, 12]]],
};

const KEYWORDS = [
  ['down', /drawdown|loss|decline|fell|fall|drop|churn|negative|worst|cut\b/],
  ['money', /revenue|profit|cost|price|margin|cash|budget|₹|\$|money|sales|fund|roi\b|investment/],
  ['people', /team|hire|hiring|talent|people|customer|employee|partner|headcount|dealer/],
  ['warning', /risk|threat|weak|issue|problem|caution|instab|noise|unvalidated|not validated|overfit/],
  ['up', /growth|grew|gain|rise|return|cagr|increase|improve|up\b|strength/],
  ['target', /target|goal|priority|priorities|strategy|objective|focus/],
  ['calendar', /year|quarter|month|week|timeline|milestone|period|q[1-4]\b/],
  ['clock', /time|delay|speed|day|slow|fast|hold/],
  ['shield', /safe|secure|protect|compliance|quality|retention|defen/],
  ['gear', /system|process|operat|plan|tune|setting|change|method|approach/],
  ['bulb', /idea|insight|means|opportunit|learn|why|suggest/],
  ['factory', /plant|capacity|production|manufactur|supply|warehouse/],
  ['search', /research|analysis|test|review|check|unseen|study/],
  ['flag', /next|step|action|milestone|launch|approve|decision/],
  ['check', /done|approved|complete|success|win|real/],
  ['bars', /result|metric|data|score|performance|summary|mix|share/],
  ['loop', /cycle|loop|flywheel|rotation|repeat/],
];
const FALLBACK = ['bulb', 'target', 'bars', 'check', 'gear', 'star', 'flag', 'bolt', 'search', 'document'];

/** Chooses an icon from the words, with a rotating fallback so neighbours differ. */
export function pickIcon(text, index = 0) {
  const lower = String(text).toLowerCase();
  const hit = KEYWORDS.find(([, re]) => re.test(lower));
  return hit ? hit[0] : FALLBACK[index % FALLBACK.length];
}
