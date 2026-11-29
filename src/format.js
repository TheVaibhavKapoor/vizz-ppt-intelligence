/** The slide description every AI connection is asked to produce. */
export const SLIDE_FORMAT = `Return one JSON object: {"title": string, "slides": [slide, ...]}.
Every slide has "type" and "title", and may have "notes" (speaker notes) and "source" (where facts came from).
Slide types and their extra fields:
- "title": "subtitle"
- "section": "subtitle"
- "bullets": "bullets": up to 6 short strings
- "columns": "columns": 2-4 of {"heading", "bullets": [up to 6 strings]}
- "kpi": "metrics": 1-4 of {"value": short string like "42%", "label"}
- "chart": "chartType": "bar"|"hbar"|"stacked"|"line"|"area"|"pie"|"doughnut", "categories": [strings], "series": [{"name", "values": [numbers, one per category]}], optional "takeaway"
- "dashboard": "metrics": 1-4 of {"value", "label"} plus "chartType", "categories", "series" as in "chart"
- "agenda": "items": up to 8 strings
- "cards": "items": 2-6 of {"title", "detail"}
- "timeline": "events": 2-8 of {"label": date or phase, "detail"}
- "funnel": "stages": 2-6 of {"label", "value"}
- "pyramid": "levels": 2-5 of {"title", "detail"}, top first
- "cycle": "steps": 3-6 of {"title", "detail"}
- "rings": "metrics": 1-4 of {"value": number 0-100, "label"}
- "waterfall": "items": 2-10 of {"label", "value": number}; the first is the starting amount, the rest are changes; optional "unit"
Any content slide may also have "takeaway": one sentence shown as a banner, and chart or table slides "insights": up to 4 short sentences.
- "table": "rows": array of rows of strings, first row is the header, at most 12 rows and 8 columns
- "process": "steps": 2-6 of {"title", "detail"}
- "matrix": "xAxis", "yAxis", "quadrants": exactly 4 of {"heading", "detail"}, ordered top-left, top-right, bottom-left, bottom-right
- "closing": "subtitle"`;

export const WRITING_RULES = `Write like a strategy consultant:
- Each content slide title is a full-sentence takeaway of at most 14 words.
- Make it a board presentation: every content slide must be a graphic (chart, dashboard, cards, timeline, funnel, process, matrix and so on). Do not use "bullets" and do not paste the source text.
- Vary the slide types. Rewrite content into short labels and phrases. Add a "takeaway" saying why the slide matters.
- Open with an executive summary ("cards") after the title.
- Never invent numbers or sources. Use only figures from the material or from research you actually did, and name the source in "source".
- Start with a "title" slide and end with a "closing" slide.`;
