// Guidance given to the agents, written from a manual review of publicly posted consulting
// decks (see docs/RESEARCH-REPORT.md). It is instruction text, not model training, and it
// contains no wording or artwork from those decks.

export const ROLES = ['strategist', 'designer', 'copywriter', 'analyst', 'critic'];

const COMMON = {
  strategist: 'Plan the story before the slides: the governing answer first, then the few reasons that support it, then the evidence. Open with a summary that a reader could act on alone. Each page answers one question, and the titles read in order should tell the whole story. End with decisions and next steps.',
  designer: 'Choose the graphic that proves the title: bars for ranking, lines for trend, stacked or mix charts for composition, before-and-after dots for change, a two-by-two for position, a table for options against criteria, arrows for a process, a timeline for dates. Label values and units directly. Prefer several small related exhibits over one oversized chart.',
  copywriter: 'Write the title as a full sentence that states the conclusion, in at most 14 words and two lines. Put the topic in the kicker, not the title. The takeaway says why it matters or what to do. Keep labels short and parallel.',
  analyst: 'Give the comparison, the size of the gap, the direction of change and what drives it, in that order. Say when a figure is an estimate, a sample or not exhaustive. Never claim a cause the material does not show.',
  critic: 'Reject the slide if the title is only a topic, if the exhibit does not support the title, if a number lacks its unit or period, if two ideas compete on one page, or if the reader cannot tell what to do with it.',
};

const STYLE = {
  advisory: {
    designer: 'Lead with one evidence exhibit and add supporting detail beside it; keep fine rules and square panels; reserve the accent color for the finding.',
    copywriter: 'Be measured and specific: name the subject, the size of the effect and the comparison.',
  },
  storyline: {
    strategist: 'Group the story under a short numbered list of questions stated in the summary, and keep every later page tied to one of them.',
    designer: 'Dense pages are welcome: comparison tables with items as rows and attributes as columns, process arrows heading the columns of a value chain, numbered frameworks, and a bottom line under complex exhibits.',
    copywriter: 'Titles may run to two full lines. Mark illustrative or partial pages as such.',
  },
  datafirst: {
    designer: 'Draw everything grey except the one series or bar that proves the point, label line ends directly, mark important changes with the size of the change, and use stacked or mix charts for composition.',
    copywriter: 'Use a plain, short headline sentence. Let the chart carry the detail.',
    critic: 'Also reject the slide if more than one thing is highlighted.',
  },
  chartled: {
    designer: 'Use one main exhibit per page, simple enough to read in seconds, with the point written underneath. Move detail tables to an appendix.',
    copywriter: 'Keep the title under 12 words.',
  },
  roadmap: {
    strategist: 'Follow background, scope, findings, risks, recommendations, then a phased roadmap with costs. Show a contents page and say which section the reader is in.',
    designer: 'Set options against the same criteria in one table with a decision column; show findings beside recommendations; draw the roadmap by period and workstream; total every cost table.',
    copywriter: 'Pair each finding with a recommendation and say when it should happen.',
  },
  transformation: {
    strategist: 'Break the story into a few numbered chapters, each opened by one large idea or question.',
    designer: 'Show two or three very large headline figures, numbered cards for requirements or actions, and paired bars with the change in a column beside them.',
    copywriter: 'Use a bold short title and a one-sentence subtitle that gives the evidence.',
  },
  board: { designer: 'Show status against plan with metric tiles, then the exhibits behind them.', strategist: 'Lead with decisions needed from the board.' },
  marketing: { strategist: 'Follow audience, insight, idea, channels, measures.', designer: 'Show the customer journey as a funnel or arrows and audiences as cards.' },
  pitch: { strategist: 'Follow problem, cost of inaction, solution, proof, offer, next step.', designer: 'Keep each page to one claim and its proof.' },
  project: { strategist: 'Lead with plan status, then risks, then what is needed from the reader.', designer: 'Use timelines, process arrows and a risk table.' },
};

/** The instructions one agent should follow for one presentation style. */
export function playbook(deckStyle, role) {
  const extra = Object.hasOwn(STYLE, deckStyle) ? STYLE[deckStyle][role] : undefined;
  return `How to work: ${COMMON[role] ?? COMMON.critic}${extra ? ` For this style: ${extra}` : ''}`;
}
