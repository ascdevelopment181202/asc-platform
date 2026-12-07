// Pure helpers for the desktop CRM. No I/O, safe to test.

export type LeadSource = "website" | "missed_call" | "text" | "facebook" | "instagram" | "booking" | "customer" | "other";

export const LEAD_SOURCES: { key: LeadSource; label: string; tone: string }[] = [
  { key: "website", label: "Website form", tone: "bg-sky-100 text-sky-800" },
  { key: "missed_call", label: "Missed call", tone: "bg-rose-100 text-rose-800" },
  { key: "text", label: "Text", tone: "bg-violet-100 text-violet-800" },
  { key: "facebook", label: "Facebook", tone: "bg-blue-100 text-blue-800" },
  { key: "instagram", label: "Instagram", tone: "bg-pink-100 text-pink-800" },
  { key: "booking", label: "Online booking", tone: "bg-amber-100 text-amber-800" },
  { key: "customer", label: "Existing customer", tone: "bg-emerald-100 text-emerald-800" },
  { key: "other", label: "Added by hand", tone: "bg-neutral-200 text-neutral-700" },
];

export const sourceLabel = (s: LeadSource) => LEAD_SOURCES.find((x) => x.key === s)?.label ?? "Other";

/** The source with the earliest date wins; nothing on record means they were added by hand or imported. */
export function leadSourceOf(firsts: Partial<Record<string, string | undefined>>): LeadSource {
  let best: LeadSource = "other";
  let at = "";
  for (const key of ["website", "missed_call", "text", "facebook", "instagram", "booking", "customer"] as LeadSource[]) {
    const t = firsts[key];
    if (t && (!at || t < at)) {
      best = key;
      at = t;
    }
  }
  return best;
}

/** "2026-12" for a date, in the client's own time zone. */
export function monthKey(iso: string, timeZone = "Europe/London"): string {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit" }).formatToParts(new Date(iso));
  return `${p.find((x) => x.type === "year")!.value}-${p.find((x) => x.type === "month")!.value}`;
}

const cell = (v: unknown) => {
  const s = v === null || v === undefined ? "" : String(v);
  // Spreadsheet formula injection: a cell starting with = + - @ is treated as text.
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

/** A CSV with a header row; opens cleanly in Excel and Google Sheets. */
export function toCsv(headers: string[], rows: unknown[][]): string {
  return "﻿" + [headers, ...rows].map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}

export type LeadBucket = { key: string; label: string; total: number; bySource: Partial<Record<LeadSource, number>> };

/** Leads per day (or per week past 31 days) for the chart on the leads page, oldest first, empty buckets kept. */
export function bucketLeads(events: { at: string; source: LeadSource }[], days: number, tz: string, now = new Date()): LeadBucket[] {
  const weekly = days > 31;
  const dayKey = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: tz });
  const out: LeadBucket[] = [];
  const index = new Map<string, LeadBucket>();
  const step = weekly ? 7 : 1;
  const n = Math.ceil(days / step);
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(now.getTime() - i * step * 86400_000);
    const key = dayKey(d);
    const label = d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: tz });
    const b: LeadBucket = { key, label, total: 0, bySource: {} };
    out.push(b);
    index.set(key, b);
  }
  for (const e of events) {
    const at = new Date(e.at);
    let b: LeadBucket | undefined;
    if (weekly) {
      const ageDays = Math.floor((now.getTime() - at.getTime()) / 86400_000);
      const slot = n - 1 - Math.floor(ageDays / 7);
      b = slot >= 0 ? out[slot] : undefined;
    } else b = index.get(dayKey(at));
    if (!b) continue;
    b.total++;
    b.bySource[e.source] = (b.bySource[e.source] ?? 0) + 1;
  }
  return out;
}

/** "+25%" style change between two periods, or null when there's nothing to compare against. */
export function changeLabel(cur: number, prev: number): { up: boolean; text: string } | null {
  if (!prev) return cur ? { up: true, text: "New" } : null;
  const pct = Math.round(((cur - prev) / prev) * 100);
  return { up: pct >= 0, text: `${pct >= 0 ? "+" : ""}${pct}%` };
}
