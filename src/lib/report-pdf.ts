import "server-only";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage, type RGB } from "pdf-lib";
import type { Client } from "./supabase";
import { clientLabel } from "./clients";
import { env } from "./env";
import { change, fridayHeadline, leadTotal, type WeekStats } from "./friday-report-text";

const A4 = { w: 595.28, h: 841.89 };
const M = 44;
const INK = rgb(0.06, 0.06, 0.055);
const SOFT = rgb(0.4, 0.39, 0.37);
const LINE = rgb(0.89, 0.88, 0.86);
const PAPER = rgb(0.985, 0.978, 0.965);
const ACCENT = rgb(0.89, 0.67, 0.17); // ASC gold
const GREEN = rgb(0.06, 0.55, 0.33);
const BAR_BG = rgb(0.93, 0.92, 0.9);

/** Standard PDF fonts only cover Western European characters. */
function safe(s: string | null | undefined): string {
  return (s ?? "")
    .replace(/[‘’‛]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/…/g, "...")
    .replace(/★/g, "*")
    .replace(/[^\n\x20-\x7E¡-ÿ€]/g, "");
}

function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const out: string[] = [];
  for (const para of safe(text).split("\n")) {
    let line = "";
    for (const word of para.split(/\s+/)) {
      if (!word) continue;
      const next = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(next, size) <= width) line = next;
      else {
        if (line) out.push(line);
        line = word;
      }
    }
    out.push(line);
  }
  return out;
}

type Ctx = { pdf: PDFDocument; page: PDFPage; y: number; reg: PDFFont; bold: PDFFont; pages: PDFPage[] };

function newPage(ctx: Ctx) {
  ctx.page = ctx.pdf.addPage([A4.w, A4.h]);
  ctx.page.drawRectangle({ x: 0, y: 0, width: A4.w, height: A4.h, color: PAPER });
  ctx.pages.push(ctx.page);
  ctx.y = A4.h - M;
}
const need = (ctx: Ctx, h: number) => {
  if (ctx.y - h < M + 30) newPage(ctx);
};
const text = (ctx: Ctx, s: string, x: number, y: number, size: number, font: PDFFont, color: RGB = INK) => ctx.page.drawText(safe(s), { x, y, size, font, color });
const right = (ctx: Ctx, s: string, xr: number, y: number, size: number, font: PDFFont, color: RGB = INK) => text(ctx, s, xr - font.widthOfTextAtSize(safe(s), size), y, size, font, color);

function heading(ctx: Ctx, s: string) {
  need(ctx, 125); // a heading never sits alone at the foot of a page
  ctx.y -= 26;
  ctx.page.drawRectangle({ x: M, y: ctx.y - 2, width: 3, height: 13, color: ACCENT });
  text(ctx, s.toUpperCase(), M + 10, ctx.y, 10, ctx.bold, SOFT);
  ctx.y -= 14;
}

function para(ctx: Ctx, s: string, size = 10.5, color: RGB = INK, indent = 0) {
  for (const line of wrap(s, ctx.reg, size, A4.w - 2 * M - indent)) {
    need(ctx, size + 6);
    text(ctx, line, M + indent, ctx.y - size, size, ctx.reg, color);
    ctx.y -= size + 5;
  }
}

/** A row of 2 to 4 number tiles. */
function tiles(ctx: Ctx, items: { label: string; value: number; was: number }[]) {
  const gap = 10;
  const w = (A4.w - 2 * M - gap * (items.length - 1)) / items.length;
  const h = 70;
  need(ctx, h + 10);
  const top = ctx.y - 6;
  items.forEach((t, i) => {
    const x = M + i * (w + gap);
    ctx.page.drawRectangle({ x, y: top - h, width: w, height: h, color: rgb(1, 1, 1), borderColor: LINE, borderWidth: 0.8 });
    text(ctx, String(t.value), x + 12, top - 32, 24, ctx.bold);
    for (const [j, l] of wrap(t.label, ctx.reg, 8.5, w - 24).slice(0, 2).entries()) text(ctx, l, x + 12, top - 46 - j * 10, 8.5, ctx.reg, SOFT);
    const diff = change(t.value, t.was);
    if (diff) text(ctx, diff, x + 12, top - h + 8, 7.5, ctx.reg, t.value > t.was ? GREEN : SOFT);
  });
  ctx.y = top - h - 4;
}

/** The weekly report as an A4 PDF: the same numbers as the report page, laid out to print or attach. */
export async function renderWeeklyReportPdf(c: Client, s: WeekStats, period: string, opts: { reportUrl?: string } = {}): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const business = clientLabel(c);
  pdf.setTitle(`${business} weekly report, ${period}`);
  pdf.setAuthor("ASC Development");
  const ctx: Ctx = { pdf, page: null as unknown as PDFPage, y: 0, reg: await pdf.embedFont(StandardFonts.Helvetica), bold: await pdf.embedFont(StandardFonts.HelveticaBold), pages: [] };
  newPage(ctx);
  const tz = c.timezone || "Europe/London";
  const w = s.cur;
  const p = s.prev;

  // Header band
  const band = 150;
  ctx.page.drawRectangle({ x: 0, y: A4.h - band, width: A4.w, height: band, color: INK });
  ctx.page.drawRectangle({ x: 0, y: A4.h - band, width: A4.w, height: 3, color: ACCENT });
  text(ctx, "WEEKLY REPORT", M, A4.h - 46, 9, ctx.bold, ACCENT);
  text(ctx, business, M, A4.h - 72, 20, ctx.bold, rgb(1, 1, 1));
  text(ctx, period, M, A4.h - 90, 10.5, ctx.reg, rgb(0.8, 0.8, 0.78));
  const total = leadTotal(w);
  right(ctx, String(total), A4.w - M, A4.h - 82, 44, ctx.bold, rgb(1, 1, 1));
  right(ctx, `leads this week${change(total, leadTotal(p)) ? `, ${change(total, leadTotal(p))}` : ""}`, A4.w - M, A4.h - 100, 9, ctx.reg, rgb(0.8, 0.8, 0.78));
  ctx.y = A4.h - band - 8;
  para(ctx, fridayHeadline(s), 11.5, INK);

  heading(ctx, "Leads");
  tiles(ctx, [
    { label: "Quote requests from the website", value: w.enquiries, was: p.enquiries },
    { label: "Missed calls texted back", value: w.textedBack, was: p.textedBack },
    { label: "Texts from customers", value: w.messages, was: p.messages },
  ]);
  tiles(ctx, [
    { label: "Taps on your phone number", value: w.callTaps, was: p.callTaps },
    { label: "Appointments booked", value: w.booked, was: p.booked },
    { label: "Missed calls in total", value: w.missedCalls, was: p.missedCalls },
  ]);
  if (s.leads.length) {
    need(ctx, 30);
    ctx.y -= 10;
    text(ctx, "This week's quote requests", M, ctx.y - 10, 9.5, ctx.bold);
    ctx.y -= 16;
    for (const l of s.leads.slice(0, 10)) {
      need(ctx, 18);
      ctx.page.drawLine({ start: { x: M, y: ctx.y - 2 }, end: { x: A4.w - M, y: ctx.y - 2 }, thickness: 0.5, color: LINE });
      text(ctx, l.name, M, ctx.y - 14, 10, ctx.bold);
      text(ctx, [l.service, l.postcode].filter(Boolean).join("  ·  ") || "Quote request", M + 170, ctx.y - 14, 9.5, ctx.reg, SOFT);
      right(ctx, new Date(l.created_at).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: tz }), A4.w - M, ctx.y - 14, 9, ctx.reg, SOFT);
      ctx.y -= 20;
    }
  }

  heading(ctx, "Website");
  tiles(ctx, [
    { label: "Visitors", value: w.visits, was: p.visits },
    { label: "Visitors sent by AI search (ChatGPT and others)", value: w.fromAi, was: p.fromAi },
  ]);
  if (w.visits) {
    const sources = [
      { label: "Google search", v: w.fromSearch },
      { label: "Google Maps", v: w.fromMaps },
      { label: "AI tools", v: w.fromAi },
      { label: "Social media", v: w.fromSocial },
      { label: "Direct and other", v: Math.max(0, w.visits - w.fromSearch - w.fromMaps - w.fromAi - w.fromSocial) },
    ];
    const max = Math.max(1, ...sources.map((x) => x.v));
    ctx.y -= 8;
    for (const src of sources) {
      need(ctx, 18);
      text(ctx, src.label, M, ctx.y - 11, 9.5, ctx.reg);
      const bx = M + 120;
      const bw = A4.w - 2 * M - 160;
      ctx.page.drawRectangle({ x: bx, y: ctx.y - 11, width: bw, height: 7, color: BAR_BG });
      if (src.v) ctx.page.drawRectangle({ x: bx, y: ctx.y - 11, width: Math.max(3, (src.v / max) * bw), height: 7, color: ACCENT });
      right(ctx, String(src.v), A4.w - M, ctx.y - 11, 9.5, ctx.bold);
      ctx.y -= 17;
    }
  }

  heading(ctx, "Google reviews");
  tiles(ctx, [
    { label: "New Google reviews", value: w.reviews, was: p.reviews },
    { label: "Review requests sent to customers", value: w.reviewRequests, was: p.reviewRequests },
  ]);
  if (s.reviewCount !== null) para(ctx, `${s.reviewCount} reviews in total${s.rating ? `, ${s.rating} stars` : ""}.`, 10, SOFT);
  for (const r of s.newReviews.slice(0, 3)) {
    need(ctx, 40);
    ctx.y -= 6;
    text(ctx, `${r.reviewer_name ?? "A customer"}${r.rating ? `, ${r.rating} out of 5 stars` : ""}`, M, ctx.y - 10, 9.5, ctx.bold);
    ctx.y -= 14;
    if (r.comment) para(ctx, `"${r.comment.slice(0, 300)}${r.comment.length > 300 ? "..." : ""}"`, 9.5, SOFT, 0);
  }

  heading(ctx, "What we did this week");
  if (s.done.length) for (const d of s.done.slice(0, 12)) para(ctx, `-  ${d}`, 10, INK, 0);
  else para(ctx, "Nothing logged automatically this week. We'll go through the work on the Monday call.", 10, SOFT);

  need(ctx, 50);
  ctx.y -= 20;
  para(ctx, opts.reportUrl ? `Live version with the latest numbers: ${opts.reportUrl}` : "", 9, SOFT);
  para(ctx, "Any questions, reply to the email or call Ayush on " + env.contactPhone + ".", 9, SOFT);

  // Footer on every page
  ctx.pages.forEach((pg, i) => {
    pg.drawLine({ start: { x: M, y: M - 4 }, end: { x: A4.w - M, y: M - 4 }, thickness: 0.5, color: LINE });
    pg.drawText(safe(`Prepared by ASC Development for ${business}`), { x: M, y: M - 18, size: 8, font: ctx.reg, color: SOFT });
    const label = `Page ${i + 1} of ${ctx.pages.length}`;
    pg.drawText(label, { x: A4.w - M - ctx.reg.widthOfTextAtSize(label, 8), y: M - 18, size: 8, font: ctx.reg, color: SOFT });
  });
  return pdf.save();
}

export const reportPdfName = (c: Client, ymd: string) => `${clientLabel(c).replace(/[^\w]+/g, "-").replace(/^-|-$/g, "")}-weekly-report-${ymd}.pdf`;

const PACK = process.env.SEO_CHROMIUM_PACK_URL || "https://github.com/Sparticuz/chromium/releases/download/v153.0.0/chromium-v153.0.0-pack.x64.tar";

/** Prints report HTML to an A4 PDF in headless Chrome, so web fonts and SVG charts come out exactly as designed. */
export async function htmlToPdf(html: string): Promise<Uint8Array> {
  let browser: import("puppeteer-core").Browser | null = null;
  try {
    const [{ default: chromium }, puppeteer] = await Promise.all([import("@sparticuz/chromium-min"), import("puppeteer-core")]);
    browser = await puppeteer.launch({ args: await puppeteer.defaultArgs({ args: chromium.args, headless: "shell" }), executablePath: await chromium.executablePath(PACK), headless: "shell" });
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: "load", timeout: 30_000 });
    await page.waitForNetworkIdle({ idleTime: 400, timeout: 15_000 }).catch(() => null);
    await page.evaluate(() => document.fonts.ready);
    const out = await page.pdf({ format: "A4", printBackground: true, preferCSSPageSize: true, margin: { top: "0", right: "0", bottom: "0", left: "0" } });
    return new Uint8Array(out);
  } finally {
    await browser?.close().catch(() => null);
  }
}
