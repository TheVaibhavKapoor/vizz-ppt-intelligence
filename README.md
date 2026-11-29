<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo-wordmark-dark.png">
    <img alt="Vizz PPT Intelligence" src="assets/logo-wordmark.png" width="640">
  </picture>
</h1>

## Turn your content into an editable PowerPoint

Paste your notes, upload a report, or add a spreadsheet table. Pick a presentation style and color palette, and Vizz builds the whole deck, with executive-level charts, findings and source notes. Open source (MIT).

### [▶ Try it in your browser](https://thevaibhavkapoor.github.io/vizz-ppt-intelligence/workspace.html) &nbsp;·&nbsp; [See the website](https://thevaibhavkapoor.github.io/vizz-ppt-intelligence/) &nbsp;·&nbsp; [Download the sample PowerPoint](docs/demos/vizz-sample-deck.pptx)

The online workspace runs entirely in your browser. Your content is not uploaded. To use AI agents or connect Claude Code or Codex, [run Vizz on your computer](#quick-start).

[![Slide with a conclusion headline, detail table, before-and-after chart, bar chart and findings column](docs/screenshots/demo-exhibit.png)](https://thevaibhavkapoor.github.io/vizz-ppt-intelligence/)

## Sample deck

Every picture is a slide exported by PowerPoint from [the sample source](examples/advisory-brief.md). All figures are illustrative.

| | |
|---|---|
| ![Cover slide](docs/screenshots/demo-cover.png) | ![Executive summary slide](docs/screenshots/demo-summary.png) |
| ![Revenue table with data bars and a mix chart](docs/screenshots/demo-mekko.png) | ![Quarterly trend slide](docs/screenshots/demo-trend.png) |

## Same content, different styles

| Answer-first storyline | Data-first |
|---|---|
| ![Answer-first storyline sample](docs/screenshots/demo-style-storyline.png) | ![Data-first sample](docs/screenshots/demo-style-datafirst.png) |
| **Bold transformation** | **Marketing story** |
| ![Bold transformation sample](docs/screenshots/demo-style-transformation.png) | ![Marketing story sample](docs/screenshots/demo-style-marketing.png) |

## How it works

1. **Add your content.** Paste text or spreadsheet rows, or upload Markdown, CSV, JSON or Word.
2. **Choose a style.** Advisory brief, Board review, Sales pitch and more, with a palette or your own brand.
3. **Generate the deck.** Vizz organizes the material into slides, draws charts and tables, and surfaces findings from your figures.
4. **Edit and export.** Refine slides in the browser, then download the `.pptx`. Text, charts, tables and shapes stay editable.

## What you can build

- **Executive and board reviews** with a summary, performance exhibits and operating priorities
- **Strategy and market analysis** with positioning matrices, Marimekko charts and segment comparisons
- **Financial and operational reviews** with waterfalls, before-and-after plots and tables with data bars
- **Branded presentations** with your own colors, fonts, logo and footer

**Smart design** needs no AI: it builds slides directly from your material and calculates trends, gaps and changes. **AI assistance** (on your computer) can shape the storyline, write headlines and speaker notes, and review slides, with proposed figures checked against your material.

## Exhibits that carry the argument

| Question your audience asks | What Vizz draws |
|---|---|
| What changed? | Before-and-after dot plots, waterfall bridges |
| Who leads, and by how much? | Highlighted bar charts, tables with data bars |
| Where does each option sit? | 2x2 positioning matrix |
| How big is each part, and what is in it? | Marimekko, stacked and doughnut charts |
| How is it trending? | Line and area charts, timelines |
| How does it work, and what next? | Process arrows, funnels, flywheels, pyramids, SWOT |

Exhibit pages put up to three exhibits beside a **What it means** column, with the source on the page.

## Presentation styles

| Strategy | Business |
|---|---|
| Advisory brief (default), Answer-first storyline, Data-first, One chart one message, Advisory roadmap, Bold transformation | Board review, Marketing story, Sales pitch, Project update |

The strategy styles draw on structural habits seen in publicly posted decks from McKinsey, Bain, Deloitte and Accenture: conclusion-led titles, one highlight color, source lines and section roadmaps. They come from a small manual review ([details](docs/STYLES.md)). All designs are original. Vizz is not affiliated with or endorsed by any of these firms, and no model was trained on their material.

## Bring your own AI

| You have | How to use it |
|---|---|
| A Claude subscription | **Connect your AI** adds Vizz to Claude Code. Sign in there and ask for a deck. |
| A ChatGPT plan | The same, through Codex |
| An API key | Claude API or any OpenAI-compatible service |
| No paid AI | A local model through [Ollama](https://ollama.com), or Smart design with no AI |

Sign-in stays inside the official tool. Vizz never asks for or stores it.

## Consulting playbooks

The agents follow written playbooks for story, exhibit choice, headlines, analysis and review, with additions for each style. What was studied, and what was not, is in the [research report](docs/RESEARCH-REPORT.md). No model was trained.

## Sign in with ChatGPT

Run Vizz on your computer, open **Connectors → Connect ChatGPT** and press **Continue with ChatGPT**. You sign in on OpenAI's page, and Vizz can then write decks using your plan, following OpenAI's [flow for open-source local apps](https://developers.openai.com/siwc/token-sharing-open-source). Availability depends on OpenAI and your plan. Sign-in tokens are stored only on your computer, in `.config/vizz/` in your home folder.

## Connect Claude

| You have | In **Connectors → Connect Claude** |
|---|---|
| A Claude subscription | Press **Connect Claude Code**, sign in inside Claude Code, and ask it for a deck |
| A Claude API key | Paste it to write decks inside Vizz. It is saved only on your computer; API use is billed separately |

There is no "Sign in with Claude" button, because Anthropic does not permit other apps to offer it.

## Quick start

Needs Node.js 20 or newer.

```
git clone https://github.com/TheVaibhavKapoor/vizz-ppt-intelligence.git
cd vizz-ppt-intelligence
npm install
npm start
```

Open http://localhost:4321 and paste [the sample content](examples/advisory-brief.md). Only this computer can reach the app. Decks are stored in `data/`.

## The agent team

| Agent | Job |
|---|---|
| Strategist | Names the deck and frames the story |
| Designer | Picks a better graphic for each text slide |
| Copywriter | Writes the headline, takeaway and speaker notes |
| Analyst | Explains patterns in your figures |
| Critic | Reviews each slide and can send the wording back once |
| Fact check (code) | Rejects figures that are not in your content |
| Art director and image agent | Describe and create cover art |

Slides are worked on in parallel. Agents may reword data slides but cannot change their figures. If an agent gives an unusable answer, the designed slide is kept.

Power the agents with a local model, the Claude API, an OpenAI-compatible service, or Codex. This makes several AI calls per slide, so paid services cost accordingly. The image agent needs an OpenAI-compatible images service.

> **Project status:** early release. Smart design and PowerPoint export are tested. The AI agents, image agent and one-click connection are tested with stand-ins only, so results with real models have not been evaluated yet.

## Connect from the terminal

```
npm run connect
```

This prints ready-made setup for Claude Code, Codex and other MCP apps. Claude Code also finds the included `.mcp.json` when started in this folder. Then ask: "Design a board deck in Vizz from this content."

Tools offered: `design_from_content`, `slide_format`, `list_templates`, `create_deck`, `get_deck`, `update_deck`, `export_pptx`.

## Ways to build a deck

| Method | What it needs | Notes |
|---|---|---|
| Smart design (default) | Nothing | No AI, works offline |
| AI agent team | A local model, API key or Codex | See above |
| Local AI model | Ollama and several GB of free disk | One pass per slide |
| Your AI, from your terminal or app | An MCP app | Vizz never handles your sign-in |
| This app runs your AI tool | Codex installed | Off until you accept the notice |
| API key | Claude or OpenAI-compatible key | Billed by the provider |

### About running AI tools from the app

Provider terms may not allow it; read them yourself, as the risk to your account is yours. Anthropic restricts third-party apps from using Claude plans without approval, so running a Claude plan from this app is **off by default**. Connect Claude Code through the connector instead, or use an API key. Setting `VIZZ_ENABLE_CLAUDE_CLI=1` turns it on at your own risk.

For Codex, the app asks for a read-only sandbox with the shell tool off; this has not been verified in a live run, and Codex may still be able to read files on your computer. Attached content can contain text that tries to steer an AI, so only attach material you trust.

## What Smart design recognizes

| Your content | Becomes |
|---|---|
| Table with numbers, or CSV | Bar, horizontal bar, line, area or stacked chart with a worked-out headline |
| Percentages adding to 100 | Doughnut chart |
| Up to 4 separate percentages | Progress rings |
| Heading with "bridge" or "waterfall" | Waterfall |
| Heading with "funnel" or "pipeline" | Funnel |
| Heading with "flywheel", "cycle" or "loop" | Cycle |
| Heading with "pyramid" or "hierarchy" | Pyramid |
| `2024: ...` style points | Timeline |
| Numbered steps | Process arrows |
| Strengths, Weaknesses, Opportunities, Threats headings in order | SWOT grid |
| Sentences containing figures | Metric cards |
| Anything else | Numbered cards |

It recognizes patterns; it does not understand or rewrite your text. Clear headings and figures give the best result. See `examples/board-report.txt`.

## Brand templates

Save your own colors, fonts, footer and logo, and use them with any style. Only use logos and brand assets you have the right to use.

## Limits

- The browser preview is close to PowerPoint, not identical. Text sizes are estimated.
- PDF and PowerPoint files cannot be attached.
- No importing of existing .pptx templates, no real-time collaboration.
- `npm audit` reports a denial-of-service issue in `image-size`, which PptxGenJS lists as a dependency. The PptxGenJS build used here does not load it.

## Branding

Image list and prompts: [docs/BRANDING.md](docs/BRANDING.md).

## Development

```
npm test
npm run build:site
```

| Path | Purpose |
|---|---|
| `src/schema.js` | Slide format and cleaning of edited decks |
| `src/compile.js`, `src/templates.js` | Layouts and styles |
| `src/export.js` | PowerPoint export |
| `src/agents.js`, `src/images.js` | Agent team and image agent |
| `src/outline.js`, `src/visuals.js` | Design engine and infographics |
| `src/ai.js`, `src/mcp.js` | AI connections and connector |
| `src/server.js`, `public/` | Local web app, editor and landing page |
| `playground/`, `scripts/build-site.js` | The online workspace and website |

MIT licensed.
