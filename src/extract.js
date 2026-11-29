import JSZip from 'jszip';
import { httpError } from './store.js';

const MAX_BYTES = 5 * 1024 * 1024;
const MAX_CHARS = 200_000;
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decode = (s) => s.replace(/&(amp|lt|gt|quot|apos|#\d+|#x[\da-f]+);/gi, (_, e) => (
  ENTITIES[e.toLowerCase()] ?? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1)))
));

async function readDocx(buffer) {
  const zip = await JSZip.loadAsync(buffer);
  const file = zip.file('word/document.xml');
  if (!file) throw httpError(400, 'This does not look like a Word document');
  // Refuse files that unpack to something huge.
  if ((file._data?.uncompressedSize ?? 0) > 20 * MAX_BYTES) throw httpError(413, 'The document is too large');
  const xml = await file.async('string');
  return [...xml.matchAll(/<w:p[ >][\s\S]*?<\/w:p>/g)]
    .map(([p]) => {
      const text = decode([...p.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>/g)].map((m) => m[1]).join('')).trim();
      if (!text) return '';
      const heading = p.match(/<w:pStyle w:val="(?:Heading(\d)|Title)"/);
      if (heading) return `${'#'.repeat(heading[1] ? Math.min(6, Number(heading[1])) : 1)} ${text}`;
      return /<w:numPr/.test(p) ? `- ${text}` : text;
    })
    .filter(Boolean)
    .join('\n');
}

export async function extractText(filename, buffer) {
  if (buffer.length > MAX_BYTES) throw httpError(413, 'Attachments are limited to 5 MB');
  let text;
  if (/\.(txt|md|markdown|csv|json)$/i.test(filename)) text = buffer.toString('utf8').replace(/^﻿/, '');
  else if (/\.docx$/i.test(filename)) text = await readDocx(buffer);
  else throw httpError(415, 'That file type is not supported. Use .txt, .md, .csv, .json or .docx');
  return text.slice(0, MAX_CHARS);
}
