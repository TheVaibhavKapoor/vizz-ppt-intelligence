<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo-wordmark-dark.png">
    <img alt="Vizz PPT Intelligence" src="assets/logo-wordmark.png" width="640">
  </picture>
</h1>

Raw content in, board-ready PowerPoint out. A free, open-source tool that runs on your computer and turns notes, reports and spreadsheet tables into editable slides full of charts, infographics and icons.

![Notes and a spreadsheet become slides with a bar chart, a donut chart, and a timeline](assets/hero-banner.png)

![Sample deck made from plain text, with made-up numbers](docs/screenshots/sample-board-deck.png)

## Features

- **Smart design, no AI needed:** charts, metric tiles, funnels, waterfalls, timelines, cycles, SWOT grids and cards from your content
- **AI agent team:** strategist, designer, copywriter, critic and art director agents, with a fact check done in code
- **Connector:** use it from Claude Code, Codex, Claude Desktop, Cursor and other MCP apps
- **Editor:** move, resize and edit in the browser
- **Real PowerPoint:** editable text, shapes, icons, tables and native charts
- **Brand templates:** your colors, fonts, footer and logo
- **Readable:** slide text is at least 14 pt (12 pt for sources and page numbers); crowded content moves to more slides

## Start

Needs Node.js 20 or newer.

```
git clone https://github.com/TheVaibhavKapoor/vizz-ppt-intelligence.git
cd vizz-ppt-intelligence
npm install
npm start
```

Open http://localhost:4321. Only this computer can reach it. Decks are stored in `data/`. Try pasting `examples/board-report.txt`.

## Colors and styles

Pick a presentation style (five strategy styles, plus board review, marketing, sales pitch and project update) and a color set or your own colors. See [docs/STYLES.md](docs/STYLES.md).

The **Connect your AI** screen adds Vizz to Claude Code or Codex in one click. You sign in inside those tools; Vizz never handles your sign-in.

## The agent team

| Agent | Job |
|---|---|
| Strategist | Names the deck and frames the story |
| Designer | Picks a better graphic for each text slide |
| Copywriter | Writes the headline, takeaway and speaker notes |
| Critic | Reviews each slide and can send the wording back once |
| Fact check (code) | Rejects figures that are not in your content |
| Art director and image agent | Describe and create cover art |

Slides are worked on in parallel. Agents may reword data slides but cannot change their figures. If an agent gives an unusable answer, the designed slide is kept.

Power the agents with a local model through [Ollama](https://ollama.com) (free), the Claude API, any OpenAI-compatible service, or the Codex command-line tool. This makes several AI calls per slide, so paid services cost accordingly. The image agent needs an OpenAI-compatible images service.

> Status: the agent team and image agent are covered by tests using stand-in model replies. Quality with real models has not been evaluated yet.

## Connect your AI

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

## Templates

Four built-in styles, plus your own (colors, fonts, footer, logo). The built-in designs are original and are not affiliated with any consulting firm. Only use logos and brand assets you have the right to use.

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
```

| Path | Purpose |
|---|---|
| `src/schema.js` | Slide format and cleaning of edited decks |
| `src/compile.js`, `src/templates.js` | Layouts and styles |
| `src/export.js` | PowerPoint export |
| `src/agents.js`, `src/images.js` | Agent team and image agent |
| `src/outline.js`, `src/visuals.js` | Design engine and infographics |
| `src/ai.js`, `src/mcp.js` | AI connections and connector |
| `src/server.js`, `public/` | Local web app and editor |

MIT licensed.
