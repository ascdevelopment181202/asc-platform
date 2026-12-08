/** Pure helpers for the website copy editor: find editable text in a page and apply saved edits. */

export type BlockKind = "title" | "description" | "text";
export type Block = { kind: BlockKind; tag: string; raw: string; text: string; section: string };
export type CopyEdit = { kind: BlockKind; find: string; replace: string };

const ENT: Record<string, string> = { "&middot;": "·", "&amp;": "&", "&#39;": "'", "&apos;": "'", "&quot;": '"', "&lt;": "<", "&gt;": ">", "&nbsp;": " ", "&pound;": "£" };
export const decode = (s: string) => s.replace(/&(amp|#39|apos|quot|lt|gt|nbsp|pound|middot);/g, (m) => ENT[m] ?? m).replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
export const encode = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/'/g, "&#39;").replace(/"/g, "&quot;");
/** Normalises what a person typed: trims, collapses spaces, keeps it on one line. */
export const clean = (s: string) => s.replace(/\s+/g, " ").trim();

const LABEL: Record<string, string> = { h1: "Main heading", h2: "Section heading", h3: "Sub-heading", p: "Paragraph", li: "List item", summary: "Question" };
export const blockLabel = (b: Block) => (b.kind === "title" ? "Google title" : b.kind === "description" ? "Google description" : LABEL[b.tag] ?? "Text");

/**
 * Finds the text a client can safely edit: the page title, meta description, and every heading,
 * paragraph, list item and FAQ question inside <main> whose content is plain text (no links or
 * formatting inside, so an edit can never break the page).
 */
export function extractBlocks(html: string): Block[] {
  const out: Block[] = [];
  const t = html.match(/<title>([^<]*)<\/title>/);
  if (t) out.push({ kind: "title", tag: "title", raw: t[1], text: decode(t[1]), section: "Search result" });
  const d = html.match(/<meta name=["']description["'] content=(["'])([^"']*)\1/);
  if (d) out.push({ kind: "description", tag: "meta", raw: d[2], text: decode(d[2]), section: "Search result" });
  const start = html.indexOf("<main");
  const end = html.indexOf("</main>", start);
  if (start < 0 || end < 0) return out;
  // Forms (the quote form) are left alone: their wording is tied to how they work.
  const main = html.slice(start, end).replace(/<form[\s\S]*?<\/form>/g, "");
  // Section names come from every h2, including styled ones that aren't editable themselves.
  const heads = [...main.matchAll(/<h2(?:\s[^>]*)?>([\s\S]*?)<\/h2>/g)].map((m) => ({ at: m.index ?? 0, name: decode(m[1].replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim() }));
  const sectionAt = (i: number) => heads.filter((h) => h.at <= i).at(-1)?.name || "Top of page";
  const seen = new Set<string>();
  const re = /<(h1|h2|h3|p|li|summary)(?:\s[^>]*)?>([^<]+)<\/\1>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(main))) {
    const raw = m[2];
    const text = decode(raw).trim();
    if (text.length < 3) continue;
    const key = `${m[1]}|${raw}`;
    if (seen.has(key)) continue; // the same text twice (e.g. a repeated call to action) is edited once
    seen.add(key);
    out.push({ kind: "text", tag: m[1], raw, text, section: sectionAt(m.index) });
  }
  return out;
}

/** Applies edits to one page. Each edit replaces the first exact match only. */
export function applyEdits(html: string, edits: CopyEdit[]) {
  let out = html;
  const applied: CopyEdit[] = [];
  const missed: CopyEdit[] = [];
  for (const e of edits) {
    let next = out;
    if (e.kind === "title") next = out.replace(`<title>${e.find}</title>`, () => `<title>${e.replace}</title>`);
    else if (e.kind === "description") {
      next = out.replace(new RegExp(`(<meta name=["']description["'] content=)(["'])${escapeRe(e.find)}\\2`), (_, a, q) => `${a}${q}${e.replace}${q}`);
      next = next.replace(new RegExp(`(<meta property=["']og:description["'] content=)(["'])${escapeRe(e.find)}\\2`), (_, a, q) => `${a}${q}${e.replace}${q}`);
    } else next = out.split(`>${e.find}</`).join(`>${e.replace}</`); // every copy, since the editor shows repeats once
    (next === out ? missed : applied).push(e);
    out = next;
  }
  return { html: out, applied, missed };
}
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Limits shown to the client. Titles over 60 and descriptions over 160 characters get cut off in Google. */
export function limitFor(kind: BlockKind) {
  return kind === "title" ? 60 : kind === "description" ? 160 : 600;
}

/** Validates one edited value before it is saved. Returns an error message or null. */
export function checkValue(kind: BlockKind, text: string) {
  const v = clean(text);
  if (!v) return "can't be empty";
  if (kind === "title" && v.length > 70) return "is too long for Google (keep it under 60 characters)";
  if (kind === "description" && v.length > 170) return "is too long for Google (keep it under 160 characters)";
  if (v.length > 1200) return "is too long";
  return null;
}

/** Turns a sitemap into page paths the client can edit (blog posts are edited elsewhere). */
export function sitemapPaths(xml: string, base: string) {
  const b = base.replace(/\/$/, "");
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)]
    .map((m) => m[1].trim())
    .filter((u) => u.startsWith(b))
    .map((u) => u.slice(b.length) || "/")
    .filter((p) => !p.startsWith("/blog"));
}

export function pageName(path: string) {
  if (path === "/") return "Home page";
  return path.replace(/^\/|\/$/g, "").split("-").map((w, i) => (i === 0 ? w[0].toUpperCase() + w.slice(1) : w)).join(" ");
}
