import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth/dal";
import { profileDisplayName } from "@/lib/data/profile";

/**
 * Exports for the outside world: the summary a job centre (France Travail)
 * asks for, and a printable week.
 *
 * Rendered on the server with pdf-lib, like the CV and the cover letter, so
 * the layout is the same everywhere and the file is a real download rather
 * than a browser print dialog. Everything is scoped to the signed-in user.
 */

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const MARGIN = 48;
const INK = rgb(0.11, 0.12, 0.14);
const MUTED = rgb(0.42, 0.44, 0.47);
const RULE = rgb(0.84, 0.85, 0.86);
const ACCENT = rgb(0.24, 0.63, 0.27);
const BAND = rgb(0.96, 0.97, 0.96);

type Fonts = { regular: PDFFont; bold: PDFFont; italic: PDFFont };

type Cursor = { page: PDFPage; y: number; fonts: Fonts; pdf: PDFDocument };

function newPage(ctx: Cursor) {
  ctx.page = ctx.pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  ctx.y = PAGE_HEIGHT - MARGIN;
}

function ensure(ctx: Cursor, needed: number) {
  if (ctx.y - needed < MARGIN) newPage(ctx);
}

/** Wraps text to a width, breaking on spaces. */
function wrap(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      line = candidate;
    } else {
      if (line) lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines.length > 0 ? lines : [""];
}

function text(ctx: Cursor, value: string, opts: { size?: number; bold?: boolean; italic?: boolean; color?: ReturnType<typeof rgb>; x?: number; width?: number; after?: number } = {}) {
  const size = opts.size ?? 10;
  const font = opts.bold ? ctx.fonts.bold : opts.italic ? ctx.fonts.italic : ctx.fonts.regular;
  const x = opts.x ?? MARGIN;
  const width = opts.width ?? PAGE_WIDTH - MARGIN - x;
  for (const line of wrap(value, font, size, width)) {
    ensure(ctx, size + 4);
    ctx.page.drawText(line, { x, y: ctx.y - size, size, font, color: opts.color ?? INK });
    ctx.y -= size + 4;
  }
  ctx.y -= opts.after ?? 0;
}

function rule(ctx: Cursor, gap = 10) {
  ensure(ctx, gap);
  ctx.page.drawLine({ start: { x: MARGIN, y: ctx.y }, end: { x: PAGE_WIDTH - MARGIN, y: ctx.y }, thickness: 0.7, color: RULE });
  ctx.y -= gap;
}

function formatDate(date: Date | null | undefined): string {
  if (!date) return "·";
  return new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" }).format(date);
}

function formatMonth(date: Date): string {
  return new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric" }).format(date);
}

async function setup(): Promise<Cursor> {
  const pdf = await PDFDocument.create();
  const fonts: Fonts = {
    regular: await pdf.embedFont(StandardFonts.Helvetica),
    bold: await pdf.embedFont(StandardFonts.HelveticaBold),
    italic: await pdf.embedFont(StandardFonts.HelveticaOblique),
  };
  const page = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  return { pdf, page, fonts, y: PAGE_HEIGHT - MARGIN };
}

/** A short header: who, what, when. Repeated on every export. */
function header(ctx: Cursor, title: string, subtitle: string) {
  text(ctx, title, { size: 18, bold: true });
  text(ctx, subtitle, { size: 9.5, color: MUTED, after: 6 });
  rule(ctx, 14);
}

export type ApplicationsExportRow = {
  company: string;
  title: string;
  location: string;
  status: string;
  appliedAt: Date | null;
  deadline: Date | null;
  nextAction: string;
  nextActionDate: Date | null;
};

async function loadRows(): Promise<{ name: string; rows: ApplicationsExportRow[] }> {
  const { id: userId } = await requireUser();
  const [user, applications] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { name: true, firstName: true, lastName: true, email: true } }),
    prisma.application.findMany({
      where: { userId, deletedAt: null },
      orderBy: [{ appliedAt: "desc" }, { updatedAt: "desc" }],
      select: {
        title: true,
        appliedAt: true,
        deadline: true,
        nextAction: true,
        nextActionDate: true,
        company: { select: { name: true } },
        country: { select: { name: true } },
        city: { select: { name: true } },
        status: { select: { label: true } },
      },
    }),
  ]);

  return {
    name: profileDisplayName(user),
    rows: applications.map((application) => ({
      company: application.company.name,
      title: application.title,
      location: [application.city?.name, application.country?.name].filter(Boolean).join(", "),
      status: application.status.label,
      appliedAt: application.appliedAt,
      deadline: application.deadline,
      nextAction: application.nextAction ?? "",
      nextActionDate: application.nextActionDate,
    })),
  };
}

/**
 * The summary a job centre asks for: who is looking, for what, and where the
 * search stands. One page when it can be.
 */
export async function buildApplicationsSummaryPdf(): Promise<Uint8Array> {
  const { name, rows } = await loadRows();
  const ctx = await setup();
  const today = new Date();

  header(ctx, "Récapitulatif de recherche", `${name} · édité le ${formatDate(today)}`);

  const sent = rows.filter((row) => row.appliedAt !== null).length;
  const inProgress = rows.filter((row) => !["Refusée", "Archivée"].includes(row.status)).length;

  text(ctx, `${rows.length} candidature${rows.length > 1 ? "s" : ""} suivie${rows.length > 1 ? "s" : ""} · ${sent} envoyée${sent > 1 ? "s" : ""} · ${inProgress} en cours`, {
    size: 10,
    color: MUTED,
    after: 14,
  });

  if (rows.length === 0) {
    text(ctx, "Aucune candidature enregistrée.", { size: 10, italic: true, color: MUTED });
  }

  const columns = [
    { key: "company" as const, label: "Entreprise", width: 96 },
    { key: "title" as const, label: "Poste", width: 118 },
    { key: "location" as const, label: "Lieu", width: 62 },
    { key: "status" as const, label: "Statut", width: 66 },
    { key: "appliedAt" as const, label: "Envoyée", width: 60 },
    { key: "nextAction" as const, label: "Suite", width: 0 },
  ];

  const rowHeight = 26;
  const drawHead = () => {
    ensure(ctx, rowHeight);
    ctx.page.drawRectangle({ x: MARGIN, y: ctx.y - rowHeight + 8, width: PAGE_WIDTH - MARGIN * 2, height: rowHeight - 4, color: BAND });
    let x = MARGIN + 4;
    for (const column of columns) {
      const width = column.width || PAGE_WIDTH - MARGIN - x - 4;
      ctx.page.drawText(column.label, { x, y: ctx.y - 12, size: 8, font: ctx.fonts.bold, color: MUTED });
      x += width;
    }
    ctx.y -= rowHeight;
  };

  drawHead();

  for (const row of rows) {
    if (ctx.y - rowHeight < MARGIN) {
      newPage(ctx);
      drawHead();
    }
    let x = MARGIN + 4;
    const cells: [string, number, boolean][] = [
      [row.company, columns[0].width, true],
      [row.title, columns[1].width, false],
      [row.location || "·", columns[2].width, false],
      [row.status, columns[3].width, false],
      [formatDate(row.appliedAt), columns[4].width, false],
      [row.nextAction || "·", PAGE_WIDTH - MARGIN - x - 4 - (columns[0].width + columns[1].width + columns[2].width + columns[3].width + columns[4].width), false],
    ];
    for (const [value, width, bold] of cells) {
      const font = bold ? ctx.fonts.bold : ctx.fonts.regular;
      const size = 8.5;
      // Clip on characters, not bytes, and end with three plain dots: the
      // ellipsis character is not in the PDF's standard font set and would
      // come out as a broken glyph.
      const characters = [...value];
      let clipped = value;
      while (characters.length > 1 && font.widthOfTextAtSize(`${clipped}...`, size) > width - 6) {
        characters.pop();
        clipped = characters.join("");
      }
      if (clipped !== value) clipped = `${clipped.trimEnd()}...`;
      ctx.page.drawText(clipped, { x, y: ctx.y - 12, size, font, color: bold ? INK : MUTED });
      x += width;
    }
    ctx.y -= rowHeight;
    ctx.page.drawLine({ start: { x: MARGIN, y: ctx.y + 8 }, end: { x: PAGE_WIDTH - MARGIN, y: ctx.y + 8 }, thickness: 0.4, color: RULE });
  }

  ctx.y -= 16;
  text(ctx, "Document établi à partir du suivi personnel des candidatures.", { size: 8, color: MUTED, italic: true });

  return ctx.pdf.save();
}

/**
 * A printable week: what is due, day by day. Used to plan the days ahead or
 * to show the search rhythm.
 */
export async function buildWeekPlanPdf(anchor = new Date()): Promise<Uint8Array> {
  const { id: userId } = await requireUser();
  const ctx = await setup();

  const start = new Date(anchor);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  const end = new Date(start);
  end.setDate(end.getDate() + 7);

  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { name: true, firstName: true, lastName: true, email: true } });
  const applications = await prisma.application.findMany({
    where: {
      userId,
      deletedAt: null,
      OR: [
        { deadline: { gte: start, lt: end } },
        { nextActionDate: { gte: start, lt: end } },
        { appliedAt: { gte: start, lt: end } },
      ],
    },
    select: {
      id: true,
      title: true,
      deadline: true,
      nextAction: true,
      nextActionDate: true,
      appliedAt: true,
      company: { select: { name: true } },
    },
  });

  header(ctx, "Planning de la semaine", `${profileDisplayName(user)} · semaine du ${formatDate(start)}`);

  const dayFormat = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" });
  let total = 0;

  for (let index = 0; index < 7; index += 1) {
    const day = new Date(start);
    day.setDate(day.getDate() + index);
    const next = new Date(day);
    next.setDate(next.getDate() + 1);

    const entries: string[] = [];
    for (const application of applications) {
      const at = (date: Date | null) => date !== null && date >= day && date < next;
      if (at(application.deadline)) entries.push(`Deadline · ${application.company.name} · ${application.title}`);
      if (at(application.nextActionDate)) entries.push(`${application.nextAction || "Action"} · ${application.company.name}`);
      if (at(application.appliedAt)) entries.push(`Envoyée · ${application.company.name} · ${application.title}`);
    }
    total += entries.length;

    ensure(ctx, 34 + entries.length * 14);
    const label = dayFormat.format(day);
    text(ctx, label.charAt(0).toUpperCase() + label.slice(1), { size: 11, bold: true });
    if (entries.length === 0) {
      text(ctx, "Rien de prévu", { size: 9, italic: true, color: MUTED, x: MARGIN + 12, after: 6 });
    } else {
      for (const entry of entries) {
        text(ctx, `-  ${entry}`, { size: 9, x: MARGIN + 12, after: 1 });
      }
      ctx.y -= 4;
    }
    rule(ctx, 8);
  }

  if (total === 0) {
    text(ctx, "Aucune échéance cette semaine.", { size: 9, italic: true, color: MUTED });
  }

  return ctx.pdf.save();
}

export function exportFileName(kind: "recapitulatif" | "planning", extension: string): string {
  const stamp = new Date().toISOString().slice(0, 10);
  return `${kind}-candidatures-${stamp}.${extension}`;
}

export { ACCENT, formatDate, formatMonth };
