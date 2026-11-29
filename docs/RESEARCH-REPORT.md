# Consulting deck research report

29 November 2026

## Summary

- **No model was trained.** Vizz gives its agents written playbooks and builds layouts in code.
- **104 of 270 pages** from seven public decks were reviewed by eye.
- **Not covered:** BCG, Ogilvy, PwC, EY and KPMG. No deck from them was reviewed.
- **Not measured:** agent output with the playbooks has not been tested with a real model.

## What was reviewed

All files came from official firm or government websites. The decks themselves are not part of this project.

| Firm | Deck | Year | Pages reviewed | Source |
|---|---|---|---|---|
| McKinsey | JD Edwards product market strategy | 2001 | 16 of 44 | [justice.gov](https://www.justice.gov/atr/media/757811/dl?inline) |
| McKinsey | Blockchain technology in the insurance sector | 2017 | 16 of 17 | [treasury.gov](https://home.treasury.gov/system/files/311/McKinsey_FACI_Blockchain_in_Insurance.pdf) |
| Bain | Global private equity report, roadshow deck | 2023 | 16 of 17 | [bain.com](https://www.bain.com/globalassets/about/2023-global-pe-report---roadshow-deck.pdf) |
| Accenture | Post and parcel industry trends | 2023 | 8 of 22 | [accenture.com](https://www.accenture.com/content/dam/accenture/final/accenture-com/document/Accenture-PostalResearch-2023-for-com.pdf) |
| Accenture | Net zero by 2050 (a report in landscape pages) | 2022 | 16 of 41 | [accenture.com](https://www.accenture.com/content/dam/accenture/final/capabilities/strategy-and-consulting/strategy/document/Accenture-Net-Zero-By-2050-Global-Report-2022.pdf) |
| Deloitte | Accelerated access review: UK mapping | 2015 | 16 of 109 | [gov.uk](https://assets.publishing.service.gov.uk/media/5a80719b40f0b623026938a6/AAR_UK_Mapping.pdf) |
| Deloitte | Town of Tillsonburg IT strategic review | 2014 | 16 of 20 | [tillsonburg.ca](https://www.tillsonburg.ca/media/v3gnjreo/h21cb3ub_deloitte-it-strategic-review-2014.pdf) |

## Habits observed, and what Vizz does with them

"Layout" means Vizz draws it. "Guidance" means only the agents are told about it.

| Seen in | Habit | In Vizz |
|---|---|---|
| McKinsey | Full-sentence titles with a topic label above | Layout |
| McKinsey | Summary page of numbered points that later pages refer back to | Guidance |
| McKinsey | Dense item-by-attribute tables with tick marks or filled circles | Plain tables are layout; marks are not built |
| McKinsey | Process arrows heading the columns of a table | Guidance |
| McKinsey | Source line and footnotes; "not exhaustive" and "example" tags | Source line is layout; tags are guidance |
| Bain | Grey charts with one red highlight | Layout |
| Bain | Change marked on the chart with a bracket | Change tags on before-and-after charts only |
| Bain | Stacked and mix (Marimekko) charts for composition | Layout |
| Bain | Two or three small charts side by side | Layout |
| Accenture | Very large section numbers | Layout |
| Accenture | Three large figures across a page; numbered cards | Layout |
| Accenture | Paired bars with a column showing the change | Layout, as before-and-after charts |
| Deloitte | Contents page that marks the current section | Contents is layout; current-section marking is not built |
| Deloitte | Options compared on risk, benefit, cost and decision | Guidance |
| Deloitte | Roadmap by half-year and workstream | Not built; simple timeline only |
| Deloitte | Detailed process maps | Not built |

## How the playbooks are used

`src/playbooks.js` holds instructions for the strategist, designer, copywriter, analyst and critic agents, with additions for each style. A connected AI receives them through the `slide_format` tool.

They shape AI-generated decks only. Smart design, which uses no AI, is unaffected.

## Limits of this review

- A small sample, mostly from 2001 to 2023, picked because it was publicly posted.
- Reviewed by eye; nothing was counted or measured.
- Public reports and court exhibits may differ from decks written for boards today.

## What would improve it

1. Review decks from BCG, Ogilvy, PwC, EY and KPMG, after choosing files you approve for download.
2. Build the missing layouts: roadmap grid, options table with ratings, tick and circle marks.
3. Run the agents with a real model on the same content, with and without playbooks, and compare.

## About training a model

Training a model on these decks is not part of this project. It would need a large licensed collection, permission from the owners, and computing hardware this computer does not have. The firms' decks are their copyright.
