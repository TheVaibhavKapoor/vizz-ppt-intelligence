import PptxGenJS from 'pptxgenjs';
import { validateDeck, SHAPE_TYPES } from './schema.js';
import { PAGE } from './page.js';
import { ICONS } from '../public/icons.js';

const hex = (c) => c.slice(1);

function addElement(pptx, slide, e) {
  const box = { x: e.x, y: e.y, w: e.w, h: e.h };
  if (e.type === 'text') {
    const text = e.bullets
      ? e.text.split('\n').filter(Boolean).map((line) => ({ text: line, options: { bullet: { indent: Math.round(e.size) }, breakLine: true, paraSpaceAfter: Math.round(e.size / 3) } }))
      : e.text;
    slide.addText(text, {
      ...box, fontSize: e.size, color: hex(e.color), fontFace: e.font, bold: e.bold, italic: e.italic,
      align: e.align, valign: e.valign, margin: 4, wrap: true, fit: 'shrink',
    });
  } else if (SHAPE_TYPES.includes(e.type)) {
    slide.addShape(pptx.ShapeType[e.type], {
      ...box, fill: { color: hex(e.fill) }, line: { type: 'none' },
      ...(e.type === 'roundRect' ? { rectRadius: Math.min(0.12, e.h / 4) } : {}),
    });
  } else if (e.type === 'icon') {
    const points = ICONS[e.name].flatMap((shape) => [
      ...shape.map(([px, py], i) => ({ x: (px / 24) * e.w, y: (py / 24) * e.h, ...(i ? {} : { moveTo: true }) })),
      { close: true },
    ]);
    slide.addShape(pptx.ShapeType.custGeom, { ...box, points, fill: { color: hex(e.fill) }, line: { type: 'none' } });
  } else if (e.type === 'image') {
    slide.addImage({ ...box, data: e.data.replace(/^data:/, '') });
  } else if (e.type === 'table') {
    const rows = e.rows.map((row, i) => row.map((text, k) => ({
      text,
      options: i === 0 ? { bold: true, color: hex(e.headerColor), fill: { color: hex(e.headerFill) } }
        : { ...(k === 0 ? { bold: true } : {}), ...(e.fills?.[i]?.[k] ? { fill: { color: hex(e.fills[i][k]) } } : {}) },
    })));
    slide.addTable(rows, {
      x: e.x, y: e.y, w: e.w, rowH: e.h / e.rows.length, fontSize: e.size, fontFace: e.font, color: hex(e.color),
      border: { type: 'solid', pt: 1, color: hex(e.lineColor) }, valign: 'middle', margin: 0.08,
    });
  } else if (e.type === 'chart') {
    const data = e.series.map((s) => ({ name: s.name, labels: e.categories, values: s.values }));
    const round = e.chartType === 'pie' || e.chartType === 'doughnut';
    const kind = e.chartType === 'hbar' || e.chartType === 'stacked' ? 'bar' : e.chartType;
    const bars = kind === 'bar';
    const values = bars ? e.series.flatMap((s) => s.values) : [];
    const zeroBaseline = bars && values.every((v) => v >= 0) ? { valAxisMinVal: 0 }
      : bars && values.every((v) => v <= 0) ? { valAxisMaxVal: 0 } : {};
    const format = e.unit ? `General"${e.unit}"` : 'General';
    // Values are written on the chart when there is room for them; the value axis is then redundant.
    const labelled = !round && !e.plain && e.categories.length * data.length <= 14 && e.chartType !== 'area' && !(e.chartType === 'line' && data.length > 1);
    let colors = e.colors;
    if (!round && data.length === 1) {
      colors = e.highlight === undefined ? e.colors.slice(0, 1) : e.categories.map((_, i) => (i === e.highlight ? e.colors[1] ?? e.colors[0] : e.colors[0]));
    }
    slide.addChart(pptx.ChartType[kind], round ? data.slice(0, 1) : data, {
      ...box,
      chartColors: colors.map(hex),
      ...(e.chartType === 'hbar' ? { barDir: 'bar', catAxisOrientation: 'maxMin' } : {}),
      ...(e.chartType === 'stacked' ? { barGrouping: 'stacked', barOverlapPct: 100 } : {}),
      ...(bars ? { barGapWidthPct: 70 } : {}),
      ...zeroBaseline,
      ...(e.chartType === 'doughnut' ? { holeSize: e.plain ? 74 : 55 } : {}),
      ...(e.chartType === 'line' ? { lineSize: 4, lineDataSymbolSize: 10 } : {}),
      showLegend: !e.plain && (round || data.length > 1),
      legendPos: round ? 'r' : 't',
      legendFontSize: e.small ? 12 : 16,
      legendFontFace: e.font,
      catAxisLabelFontSize: e.small ? 12 : 16,
      catAxisLabelFontFace: e.font,
      catAxisLabelColor: hex(e.color),
      // Keep category names at the bottom even when values are negative.
      ...(!round && e.chartType !== 'hbar' ? { catAxisLabelPos: 'low' } : {}),
      valAxisLabelFontSize: e.small ? 12 : 14,
      valAxisLabelColor: hex(e.color),
      valAxisLabelFormatCode: format,
      valAxisHidden: labelled && e.chartType !== 'stacked',
      valGridLine: labelled ? { style: 'none' } : { color: 'D9D9D9', size: 1 },
      showValue: labelled,
      showPercent: round && !e.plain,
      dataLabelFontSize: e.small ? 12 : round ? 18 : 16,
      dataLabelFontBold: true,
      dataLabelFontFace: e.font,
      // PowerPoint works out shares as fractions, which need a percent format of their own.
      dataLabelFormatCode: round ? '0%' : format,
      dataLabelColor: round ? 'FFFFFF' : hex(e.color),
      ...(e.chartType === 'line' ? { dataLabelPosition: 't' } : {}),
      ...(e.chartType === 'stacked' ? { dataLabelColor: 'FFFFFF' } : {}),
    });
  }
}

/** Builds a .pptx buffer made of native, editable PowerPoint objects. */
export async function exportPptx(raw, outputType = 'nodebuffer') {
  const deck = validateDeck(raw);
  const pptx = new PptxGenJS();
  pptx.defineLayout({ name: 'WIDE', width: PAGE.w, height: PAGE.h });
  pptx.layout = 'WIDE';
  pptx.title = deck.title;
  for (const s of deck.slides) {
    const slide = pptx.addSlide();
    slide.background = { color: hex(s.background) };
    for (const e of s.elements) addElement(pptx, slide, e);
    if (s.notes) slide.addNotes(s.notes);
  }
  return pptx.write({ outputType });
}
