import JSZip from "jszip";

/**
 * A Word CV used as a model: its layout is kept to the letter, only its words
 * change.
 *
 * The body of a .docx is one XML file. Each paragraph is cut into segments:
 * a segment is a stretch of text with one formatting (the bold job title, then
 * the grey dates), ended by a tab or a line break as well. The writer then puts
 * new words back into the same segments, so the bold stays on the title, the
 * tab still pushes the dates to the right margin, and fonts, colours, columns,
 * tables, pictures and text boxes are never touched.
 *
 * Only what already exists can be rewritten or removed: the model decides how
 * many lines the CV has.
 */

/** One paragraph of the model, as the AI and the editor see it. */
export type TemplateParagraph = { id: number; segments: string[] };

/** A paragraph of a CV written into the model: its original words and the
 * adapted ones, or null when it is taken out. */
export type TemplateParagraphEdit = { id: number; original: string[]; segments: string[] | null };

const BODY_PATH = "word/document.xml";
/** The body of a real CV is a few hundred kilobytes: past this, the file is
 * not a CV (or is built to exhaust the server when unzipped). */
const MAX_BODY_BYTES = 8 * 1024 * 1024;
/** All the parts together, pictures included: the writer unzips every part
 * to zip the file again, so an archive that swells past this is refused. */
const MAX_UNZIPPED_BYTES = 60 * 1024 * 1024;

function announcedSize(file: JSZip.JSZipObject): number {
  const size = (file as unknown as { _data?: { uncompressedSize?: number } })._data?.uncompressedSize;
  return typeof size === "number" ? size : 0;
}

type TextSpan = { openStart: number; openEnd: number; closeStart: number };
type Segment = { texts: TextSpan[] };
type ScannedParagraph = { start: number; end: number; segments: Segment[]; inFallback: boolean };

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

function decodeXml(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (whole, code: string) => {
    if (code[0] !== "#") return ENTITIES[code.toLowerCase()] ?? whole;
    const value = code[1] === "x" || code[1] === "X" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
    return Number.isFinite(value) ? String.fromCodePoint(value) : whole;
  });
}

function encodeXml(text: string): string {
  // Control characters are not allowed in XML 1.0 and would make Word refuse the file.
  const clean = text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");
  return clean.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/**
 * Finds the paragraphs that hold text directly. A paragraph that wraps a text
 * box holds other paragraphs: only the inner ones are kept. Text boxes are
 * often written twice (a modern version and a fallback for old Word), so the
 * fallback copies are marked to receive the same words later.
 */
function scanParagraphs(xml: string): ScannedParagraph[] {
  const tag = /<(\/?)(w:p|mc:Fallback)(?=[\s>/])[^>]*?(\/?)>/g;
  const stack: { start: number; hasChild: boolean }[] = [];
  const found: ScannedParagraph[] = [];
  let fallbackDepth = 0;
  for (let match = tag.exec(xml); match; match = tag.exec(xml)) {
    const [whole, closing, name, selfClosing] = match;
    if (name === "mc:Fallback") {
      if (selfClosing) continue;
      fallbackDepth += closing ? -1 : 1;
      continue;
    }
    if (selfClosing) continue;
    if (!closing) {
      if (stack.length > 0) stack[stack.length - 1].hasChild = true;
      stack.push({ start: match.index, hasChild: false });
      continue;
    }
    const open = stack.pop();
    if (!open || open.hasChild) continue;
    const end = match.index + whole.length;
    found.push({ start: open.start, end, segments: scanSegments(xml, open.start, end), inFallback: fallbackDepth > 0 });
  }
  return found.sort((first, second) => first.start - second.start);
}

/** Cuts a paragraph into segments of one formatting each. */
function scanSegments(xml: string, start: number, end: number): Segment[] {
  const token =
    /<w:rPr>[\s\S]*?<\/w:rPr>|<w:r(?=[\s>])[^>]*>|<\/w:r>|<w:t(?=[\s>])[^>]*>([\s\S]*?)<\/w:t>|<w:(?:tab|br|cr|ptab|drawing|sym|noBreakHyphen|softHyphen|object|pict)(?=[\s>/])/g;
  token.lastIndex = start;
  const segments: Segment[] = [];
  let inRun = false;
  let runFormat = "";
  let lastFormat: string | null = null;
  let broken = true;
  for (let match = token.exec(xml); match && match.index < end; match = token.exec(xml)) {
    const text = match[0];
    if (text.startsWith("<w:rPr>")) {
      if (inRun) runFormat = text;
    } else if (text === "</w:r>") {
      inRun = false;
    } else if (match[1] !== undefined) {
      // A text element (the capture only exists for it: "<w:tab" also starts with "<w:t").
      if (!inRun) continue;
      const openEnd = match.index + text.indexOf(">") + 1;
      const span = { openStart: match.index, openEnd, closeStart: match.index + text.length - "</w:t>".length };
      if (broken || runFormat !== lastFormat || segments.length === 0) segments.push({ texts: [span] });
      else segments[segments.length - 1].texts.push(span);
      lastFormat = runFormat;
      broken = false;
    } else if (/^<w:r[\s>]/.test(text)) {
      inRun = true;
      runFormat = "";
    } else if (inRun) {
      broken = true;
    }
  }
  return segments;
}

function segmentText(xml: string, segment: Segment): string {
  return segment.texts.map((span) => decodeXml(xml.slice(span.openEnd, span.closeStart))).join("");
}

function paragraphSegments(xml: string, paragraph: ScannedParagraph): string[] {
  return paragraph.segments.map((segment) => segmentText(xml, segment));
}

function hasWords(segments: string[]): boolean {
  return segments.some((segment) => segment.trim().length > 0);
}

async function openBody(buffer: Buffer): Promise<{ zip: JSZip; xml: string }> {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(buffer);
  } catch {
    throw new Error("Ce fichier n'est pas un document Word (.docx) lisible.");
  }
  const body = zip.file(BODY_PATH);
  if (!body) throw new Error("Ce fichier n'est pas un document Word (.docx) lisible.");
  // The sizes announced by the archive, checked before anything is unzipped.
  const total = Object.values(zip.files).reduce((sum, file) => sum + announcedSize(file), 0);
  if (announcedSize(body) > MAX_BODY_BYTES || total > MAX_UNZIPPED_BYTES) throw new Error("Ce document est trop lourd pour servir de modèle.");
  const xml = await body.async("string");
  if (xml.length > MAX_BODY_BYTES) throw new Error("Ce document est trop lourd pour servir de modèle.");
  return { zip, xml };
}

/** The paragraphs with words, in reading order, numbered from 1. */
function listedParagraphs(xml: string): { listed: { id: number; paragraph: ScannedParagraph; segments: string[] }[]; fallback: ScannedParagraph[] } {
  const listed: { id: number; paragraph: ScannedParagraph; segments: string[] }[] = [];
  const fallback: ScannedParagraph[] = [];
  for (const paragraph of scanParagraphs(xml)) {
    if (paragraph.inFallback) {
      fallback.push(paragraph);
      continue;
    }
    const segments = paragraphSegments(xml, paragraph);
    if (hasWords(segments)) listed.push({ id: listed.length + 1, paragraph, segments });
  }
  return { listed, fallback };
}

/** Reads the paragraphs of a Word model. Throws a readable error when the
 * file is not a .docx. */
export async function readTemplateParagraphs(buffer: Buffer): Promise<TemplateParagraph[]> {
  const { xml } = await openBody(buffer);
  return listedParagraphs(xml).listed.map(({ id, segments }) => ({ id, segments }));
}

/** True when the paragraph is the only one of a table cell: Word needs at
 * least one paragraph there, so it is emptied instead of removed. */
function isLastOfCell(xml: string, paragraph: ScannedParagraph): boolean {
  const before = xml.slice(Math.max(0, paragraph.start - 2000), paragraph.start);
  const after = xml.slice(paragraph.end, paragraph.end + 40);
  return /<w:tc(?:\s[^>]*)?>\s*(?:<w:tcPr>[\s\S]*?<\/w:tcPr>\s*)?$/.test(before) && /^\s*<\/w:tc>/.test(after);
}

/** The new XML of one paragraph, or "" to remove it. */
function rewriteParagraph(xml: string, paragraph: ScannedParagraph, segments: string[] | null): string {
  const removing = segments === null;
  if (removing && !isLastOfCell(xml, paragraph)) return "";
  const target = removing ? paragraph.segments.map(() => "") : segments;
  // A reply with another number of segments still lands: all of it in the first one.
  const fitted = target.length === paragraph.segments.length ? target : [target.join(" "), ...paragraph.segments.slice(1).map(() => "")];

  const replacements: { from: number; to: number; text: string }[] = [];
  paragraph.segments.forEach((segment, index) => {
    segment.texts.forEach((span, spanIndex) => {
      const words = spanIndex === 0 ? fitted[index] ?? "" : "";
      replacements.push({ from: span.openStart, to: span.closeStart, text: `<w:t xml:space="preserve">${encodeXml(words)}` });
    });
  });
  let result = "";
  let cursor = paragraph.start;
  for (const replacement of replacements) {
    result += xml.slice(cursor, replacement.from) + replacement.text;
    cursor = replacement.to;
  }
  return result + xml.slice(cursor, paragraph.end);
}

/**
 * Writes the adapted words into the model and returns the new .docx. A
 * paragraph without an edit keeps its words; the fallback copy of a text box
 * receives the words of the paragraph it repeats.
 */
export async function fillTemplate(buffer: Buffer, edits: Pick<TemplateParagraphEdit, "id" | "segments">[]): Promise<Buffer> {
  const { zip, xml } = await openBody(buffer);
  const { listed, fallback } = listedParagraphs(xml);
  const byId = new Map(edits.map((edit) => [edit.id, edit.segments]));

  const changes: { paragraph: ScannedParagraph; segments: string[] | null }[] = [];
  const pendingByText = new Map<string, (string[] | null)[]>();
  for (const { id, paragraph, segments } of listed) {
    if (!byId.has(id)) continue;
    const next = byId.get(id) ?? null;
    changes.push({ paragraph, segments: next });
    const key = segments.join("");
    pendingByText.set(key, [...(pendingByText.get(key) ?? []), next]);
  }
  for (const paragraph of fallback) {
    const queue = pendingByText.get(paragraphSegments(xml, paragraph).join(""));
    if (queue && queue.length > 0) changes.push({ paragraph, segments: queue.shift() ?? null });
  }

  changes.sort((first, second) => second.paragraph.start - first.paragraph.start);
  let next = xml;
  for (const change of changes) {
    next = next.slice(0, change.paragraph.start) + rewriteParagraph(next, change.paragraph, change.segments) + next.slice(change.paragraph.end);
  }
  zip.file(BODY_PATH, next);
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}

/** Reads a stored CV written into a model, tolerating anything malformed. */
export function parseTemplateContent(raw: string | null | undefined): TemplateParagraphEdit[] | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return null;
    const strings = (list: unknown): string[] | null => (Array.isArray(list) && list.every((item) => typeof item === "string") ? list : null);
    const edits = value.flatMap((item): TemplateParagraphEdit[] => {
      if (typeof item !== "object" || item === null) return [];
      const record = item as Record<string, unknown>;
      const original = strings(record.original);
      if (typeof record.id !== "number" || !original) return [];
      return [{ id: record.id, original, segments: record.segments === null ? null : (strings(record.segments) ?? original) }];
    });
    return edits.length > 0 ? edits : null;
  } catch {
    return null;
  }
}
