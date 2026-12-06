import "server-only";
import { db, type Client } from "./supabase";
import type { Contact, Stage } from "./sms";
import { normalizePhone } from "./phone";
import { leadSourceOf, monthKey, type LeadSource } from "./crm-desk-pure";
import { photoNote } from "./enquiry-pure";

export { LEAD_SOURCES, leadSourceOf, monthKey, sourceLabel, type LeadSource } from "./crm-desk-pure";

/** One way a customer got in touch. */
export type LeadEvent = {
  key: string;
  at: string;
  source: LeadSource;
  contactId: string | null;
  name: string | null;
  phone: string | null;
  email: string | null;
  detail: string;
  stage: Stage | null;
  valuePence: number | null;
};

type ContactLite = Pick<Contact, "id" | "name" | "phone" | "email" | "stage" | "job_value_pence" | "tags"> & { created_at: string };
const CONTACT_FIELDS = "id, name, phone, email, stage, job_value_pence, created_at, tags";

async function contactsByIds(clientId: string, ids: string[]): Promise<Map<string, ContactLite>> {
  const map = new Map<string, ContactLite>();
  const unique = [...new Set(ids.filter(Boolean))];
  for (let i = 0; i < unique.length; i += 200) {
    const { data } = await db().from("contacts").select(CONTACT_FIELDS).eq("client_id", clientId).in("id", unique.slice(i, i + 200)).returns<ContactLite[]>();
    for (const c of data ?? []) map.set(c.id, c);
  }
  return map;
}

async function contactsByPhones(clientId: string, phones: string[]): Promise<Map<string, ContactLite>> {
  const map = new Map<string, ContactLite>();
  const unique = [...new Set(phones.filter(Boolean))];
  for (let i = 0; i < unique.length; i += 200) {
    const { data } = await db().from("contacts").select(CONTACT_FIELDS).eq("client_id", clientId).in("phone", unique.slice(i, i + 200)).returns<ContactLite[]>();
    for (const c of data ?? []) map.set(c.phone, c);
  }
  return map;
}

/**
 * Every lead event in a window, newest first: website forms, missed calls, new text conversations and online bookings.
 * Texts from customers who were already asked for a review are replies, not leads, so they're left out.
 */
export async function leadEvents(c: Pick<Client, "id" | "country">, since: string, until = new Date().toISOString()): Promise<LeadEvent[]> {
  const [enq, calls, replies, bookings] = await Promise.all([
    db().from("enquiries").select("id, created_at, name, phone, email, postcode, service, message, contact_id, photos").eq("client_id", c.id).gte("created_at", since).lt("created_at", until).order("created_at", { ascending: false }).limit(2000).returns<{ id: string; created_at: string; name: string; phone: string | null; email: string | null; postcode: string | null; service: string | null; message: string | null; contact_id: string | null; photos: string[] | null }[]>(),
    db().from("calls").select("id, created_at, contact_id, from_number, text_sent, skipped_reason").eq("client_id", c.id).gte("created_at", since).lt("created_at", until).order("created_at", { ascending: false }).limit(2000).returns<{ id: string; created_at: string; contact_id: string | null; from_number: string | null; text_sent: boolean; skipped_reason: string | null }[]>(),
    db().from("replies").select("id, created_at, contact_id, from_number, body, channel").eq("client_id", c.id).gte("created_at", since).lt("created_at", until).order("created_at", { ascending: true }).limit(3000).returns<{ id: string; created_at: string; contact_id: string | null; from_number: string; body: string | null; channel: string }[]>(),
    db().from("appointments").select("id, created_at, contact_id, title, starts_at, status").eq("client_id", c.id).eq("source", "booking").gte("created_at", since).lt("created_at", until).order("created_at", { ascending: false }).limit(1000).returns<{ id: string; created_at: string; contact_id: string | null; title: string; starts_at: string; status: string }[]>(),
  ]);

  // Texts: the first message of a new conversation only (nothing from them in the 14 days before), and not replies to review requests.
  const replyContacts = [...new Set((replies.data ?? []).map((r) => r.contact_id).filter((x): x is string => !!x))];
  const reviewed = new Set<string>();
  const recentBefore = new Map<string, string>();
  if (replyContacts.length) {
    const { data: jobs } = await db().from("jobs").select("contact_id, created_at").eq("client_id", c.id).in("contact_id", replyContacts.slice(0, 500)).returns<{ contact_id: string; created_at: string }[]>();
    for (const j of jobs ?? []) reviewed.add(`${j.contact_id}|${j.created_at}`);
    const earlier = new Date(new Date(since).getTime() - 14 * 86400_000).toISOString();
    const { data: prior } = await db().from("replies").select("contact_id, created_at").eq("client_id", c.id).in("contact_id", replyContacts.slice(0, 500)).gte("created_at", earlier).lt("created_at", since).returns<{ contact_id: string; created_at: string }[]>();
    for (const p of prior ?? []) recentBefore.set(p.contact_id, p.created_at);
  }
  const jobTimes = new Map<string, string[]>();
  for (const k of reviewed) {
    const [id, at] = k.split("|");
    jobTimes.set(id, [...(jobTimes.get(id) ?? []), at]);
  }
  const lastText = new Map<string, string>(recentBefore);
  const newTexts: typeof replies.data = [];
  for (const r of replies.data ?? []) {
    const id = r.contact_id ?? r.from_number;
    const prev = lastText.get(id);
    lastText.set(id, r.created_at);
    if (prev && new Date(r.created_at).getTime() - new Date(prev).getTime() < 14 * 86400_000) continue;
    if (r.contact_id && (jobTimes.get(r.contact_id) ?? []).some((t) => t <= r.created_at)) continue;
    newTexts!.push(r);
  }

  const enqRows = enq.data ?? [];
  const byPhone = await contactsByPhones(c.id, enqRows.filter((e) => !e.contact_id && e.phone).map((e) => normalizePhone(e.phone, c.country === "US" ? "US" : "GB") ?? ""));
  const byId = await contactsByIds(c.id, [...enqRows.map((e) => e.contact_id ?? ""), ...(calls.data ?? []).map((x) => x.contact_id ?? ""), ...newTexts!.map((x) => x.contact_id ?? ""), ...(bookings.data ?? []).map((x) => x.contact_id ?? "")]);
  const ct = (id: string | null, phone?: string | null) => (id ? byId.get(id) : phone ? byPhone.get(normalizePhone(phone, c.country === "US" ? "US" : "GB") ?? "") : undefined) ?? null;

  const events: LeadEvent[] = [];
  for (const e of enqRows) {
    const x = ct(e.contact_id, e.phone);
    events.push({ key: `e:${e.id}`, at: e.created_at, source: "website", contactId: x?.id ?? null, name: e.name || x?.name || null, phone: e.phone, email: e.email, detail: ([e.service, e.postcode, e.message].filter(Boolean).join(" · ") || "Quote request") + photoNote(e.photos?.length), stage: x?.stage ?? null, valuePence: x?.job_value_pence ?? null });
  }
  for (const k of calls.data ?? []) {
    const x = ct(k.contact_id);
    events.push({ key: `c:${k.id}`, at: k.created_at, source: "missed_call", contactId: x?.id ?? null, name: x?.name ?? null, phone: k.from_number, email: x?.email ?? null, detail: k.text_sent ? "Missed call, texted back automatically" : k.skipped_reason === "repeat_caller" ? "Called again" : `Missed call${k.skipped_reason ? ` (not texted: ${k.skipped_reason.replace(/_/g, " ")})` : ""}`, stage: x?.stage ?? null, valuePence: x?.job_value_pence ?? null });
  }
  for (const r of newTexts!) {
    const x = ct(r.contact_id);
    const social = r.channel === "messenger" ? "facebook" : r.channel === "instagram" ? "instagram" : null;
    events.push({ key: `t:${r.id}`, at: r.created_at, source: social ?? "text", contactId: x?.id ?? null, name: x?.name ?? null, phone: r.from_number, email: x?.email ?? null, detail: (r.body ?? "").slice(0, 200) || (social ? "Sent a message" : "Sent a text"), stage: x?.stage ?? null, valuePence: x?.job_value_pence ?? null });
  }
  for (const b of bookings.data ?? []) {
    const x = ct(b.contact_id);
    events.push({ key: `b:${b.id}`, at: b.created_at, source: "booking", contactId: x?.id ?? null, name: x?.name ?? null, phone: x?.phone ?? null, email: x?.email ?? null, detail: `${b.title}${b.status === "cancelled" ? " (cancelled)" : ""}`, stage: x?.stage ?? null, valuePence: x?.job_value_pence ?? null });
  }
  return events.sort((a, b) => b.at.localeCompare(a.at));
}

/** Everything that has happened with one customer, newest first. */
export type TimelineItem = { at: string; kind: string; title: string; body?: string; tone: "in" | "out" | "note" | "money" | "review" | "system"; href?: string };

export async function customerTimeline(c: Pick<Client, "id" | "country" | "dashboard_token">, contact: Pick<Contact, "id" | "phone" | "email">): Promise<TimelineItem[]> {
  const id = contact.id;
  const q = <T,>(table: string, fields: string) => db().from(table).select(fields).eq("client_id", c.id).eq("contact_id", id).order("created_at", { ascending: false }).limit(300).returns<T[]>();
  const enqByPhone = db().from("enquiries").select("id, created_at, name, phone, email, postcode, service, message, photos").eq("client_id", c.id).or(`contact_id.eq.${id},phone.eq.${contact.phone}${contact.email ? `,email.eq.${contact.email}` : ""}`).limit(100).returns<{ id: string; created_at: string; service: string | null; postcode: string | null; message: string | null; photos: string[] | null }[]>();
  const [enq, calls, replies, sms, appts, docs, jobs, reviews, notes, tasks] = await Promise.all([
    enqByPhone,
    q<{ created_at: string; text_sent: boolean }>("calls", "created_at, text_sent"),
    q<{ created_at: string; body: string | null; channel: string }>("replies", "created_at, body, channel"),
    q<{ created_at: string; body: string; kind: string; status: string; channel: string }>("sms_log", "created_at, body, kind, status, channel"),
    q<{ created_at: string; title: string; starts_at: string; status: string; source: string }>("appointments", "created_at, title, starts_at, status, source"),
    q<{ id: string; created_at: string; kind: string; number: number; status: string; total_pence: number; currency: string; accepted_at: string | null; paid_at: string | null }>("documents", "id, created_at, kind, number, status, total_pence, currency, accepted_at, paid_at"),
    q<{ created_at: string; review_clicked_at: string | null; rating: number | null; feedback: string | null }>("jobs", "created_at, review_clicked_at, rating, feedback"),
    db().from("google_reviews").select("created_at, rating, comment").eq("client_id", c.id).eq("contact_id", id).limit(20).returns<{ created_at: string; rating: number | null; comment: string | null }[]>(),
    q<{ created_at: string; body: string }>("contact_notes", "created_at, body"),
    q<{ created_at: string; title: string; due_at: string; done_at: string | null }>("contact_tasks", "created_at, title, due_at, done_at"),
  ]);
  const money = (p: number, cur: string) => new Intl.NumberFormat("en-GB", { style: "currency", currency: cur || "GBP" }).format(p / 100);
  const items: TimelineItem[] = [];
  for (const e of enq.data ?? []) items.push({ at: e.created_at, kind: "Website form", title: `Quote request${e.service ? `: ${e.service}` : ""}`, body: ([e.postcode, e.message].filter(Boolean).join(" · ") + photoNote(e.photos?.length)).replace(/^ · /, "") || undefined, tone: "in" });
  for (const x of calls.data ?? []) items.push({ at: x.created_at, kind: "Missed call", title: x.text_sent ? "Missed call, texted back" : "Missed call", tone: "in" });
  for (const x of replies.data ?? []) items.push({ at: x.created_at, kind: x.channel === "messenger" ? "Facebook" : x.channel === "instagram" ? "Instagram" : "Text in", title: x.channel === "messenger" ? "They messaged on Facebook" : x.channel === "instagram" ? "They messaged on Instagram" : "They texted", body: x.body ?? undefined, tone: "in" });
  for (const x of sms.data ?? []) items.push({ at: x.created_at, kind: x.kind === "review" ? "Review request" : x.kind === "missed_call" ? "Auto text" : x.channel === "messenger" ? "Facebook" : x.channel === "instagram" ? "Instagram" : "Text out", title: x.kind === "review" ? "Asked for a review" : x.kind === "missed_call" ? "Missed-call text sent" : x.channel !== "sms" && x.channel ? "Reply sent" : "Text sent", body: x.body + (x.status === "failed" ? " (failed)" : ""), tone: "out" });
  for (const x of appts.data ?? []) items.push({ at: x.created_at, kind: x.source === "booking" ? "Online booking" : "Booking", title: `${x.title}, ${new Date(x.starts_at).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Europe/London" })}`, body: x.status === "booked" ? undefined : x.status, tone: x.source === "booking" ? "in" : "system" });
  for (const d of docs.data ?? []) {
    const label = `${d.kind === "quote" ? "Quote" : "Invoice"} ${d.number}, ${money(d.total_pence, d.currency)}`;
    items.push({ at: d.created_at, kind: d.kind === "quote" ? "Quote" : "Invoice", title: `${label} (${d.status})`, tone: "money", href: `/m/${c.dashboard_token}/docs/${d.id}` });
    if (d.accepted_at) items.push({ at: d.accepted_at, kind: "Quote accepted", title: `${label} accepted`, tone: "money" });
    if (d.paid_at) items.push({ at: d.paid_at, kind: "Paid", title: `${label} paid`, tone: "money" });
  }
  for (const j of jobs.data ?? []) {
    if (j.review_clicked_at) items.push({ at: j.review_clicked_at, kind: "Review", title: `Opened the review link${j.rating ? `, rated ${j.rating}/5` : ""}`, tone: "review" });
    if (j.feedback) items.push({ at: j.created_at, kind: "Feedback", title: "Private feedback", body: j.feedback, tone: "review" });
  }
  for (const r of reviews.data ?? []) items.push({ at: r.created_at, kind: "Google review", title: `${"★".repeat(r.rating ?? 0)} Google review`, body: r.comment ?? undefined, tone: "review" });
  for (const n of notes.data ?? []) items.push({ at: n.created_at, kind: "Note", title: "Note", body: n.body, tone: "note" });
  for (const t of tasks.data ?? []) items.push({ at: t.created_at, kind: "Task", title: `${t.done_at ? "Done" : "To do"}: ${t.title}`, body: `Due ${new Date(t.due_at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Europe/London" })}`, tone: "system" });
  return items.sort((a, b) => b.at.localeCompare(a.at));
}

/** How each customer first got in touch, from the earliest thing on record. */
export async function firstSources(c: Pick<Client, "id" | "country">, contactIds: string[]): Promise<Map<string, LeadSource>> {
  const out = new Map<string, LeadSource>();
  if (!contactIds.length) return out;
  const ids = contactIds.slice(0, 1000);
  const first = (rows: { contact_id: string | null; created_at: string }[] | null) => {
    const m = new Map<string, string>();
    for (const r of rows ?? []) if (r.contact_id && (!m.has(r.contact_id) || r.created_at < m.get(r.contact_id)!)) m.set(r.contact_id, r.created_at);
    return m;
  };
  const [e, k, r, b, j] = await Promise.all([
    db().from("enquiries").select("contact_id, created_at").eq("client_id", c.id).in("contact_id", ids).returns<{ contact_id: string | null; created_at: string }[]>(),
    db().from("calls").select("contact_id, created_at").eq("client_id", c.id).in("contact_id", ids).returns<{ contact_id: string | null; created_at: string }[]>(),
    db().from("replies").select("contact_id, created_at, channel").eq("client_id", c.id).in("contact_id", ids).returns<{ contact_id: string | null; created_at: string; channel: string }[]>(),
    db().from("appointments").select("contact_id, created_at").eq("client_id", c.id).eq("source", "booking").in("contact_id", ids).returns<{ contact_id: string | null; created_at: string }[]>(),
    db().from("jobs").select("contact_id, created_at").eq("client_id", c.id).in("contact_id", ids).returns<{ contact_id: string | null; created_at: string }[]>(),
  ]);
  const byCh = (ch: string) => first((r.data ?? []).filter((x) => x.channel === ch));
  const maps = { website: first(e.data), missed_call: first(k.data), text: byCh("sms"), facebook: byCh("messenger"), instagram: byCh("instagram"), booking: first(b.data), customer: first(j.data) };
  for (const id of ids) out.set(id, leadSourceOf(Object.fromEntries(Object.entries(maps).map(([s, m]) => [s, m.get(id)])) as Record<string, string | undefined>));
  return out;
}

export type MonthRow = { month: string; bySource: Record<LeadSource, number>; leads: number; won: number; quotedPence: number; paidPence: number; reviews: number; textedBack: number; missed: number };

/** Leads by source per month, how many became work, money quoted and paid, and reviews. */
export async function monthlyReport(c: Pick<Client, "id" | "country" | "timezone">, months = 6): Promise<MonthRow[]> {
  const start = new Date();
  start.setUTCDate(1);
  start.setUTCHours(0, 0, 0, 0);
  start.setUTCMonth(start.getUTCMonth() - (months - 1));
  const since = start.toISOString();
  const tz = c.timezone || "Europe/London";
  const [events, docs, reviews, calls] = await Promise.all([
    leadEvents(c, since),
    db().from("documents").select("kind, status, total_pence, created_at, paid_at").eq("client_id", c.id).gte("created_at", since).returns<{ kind: string; status: string; total_pence: number; created_at: string; paid_at: string | null }[]>(),
    db().from("google_reviews").select("created_at").eq("client_id", c.id).gte("created_at", since).returns<{ created_at: string }[]>(),
    db().from("calls").select("created_at, text_sent").eq("client_id", c.id).gte("created_at", since).returns<{ created_at: string; text_sent: boolean }[]>(),
  ]);
  const rows = new Map<string, MonthRow>();
  for (let i = 0; i < months; i++) {
    const d = new Date(start);
    d.setUTCMonth(d.getUTCMonth() + i);
    const m = d.toISOString().slice(0, 7);
    rows.set(m, { month: m, bySource: { website: 0, missed_call: 0, text: 0, facebook: 0, instagram: 0, booking: 0, customer: 0, other: 0 }, leads: 0, won: 0, quotedPence: 0, paidPence: 0, reviews: 0, textedBack: 0, missed: 0 });
  }
  const seen = new Set<string>();
  for (const e of events) {
    const r = rows.get(monthKey(e.at, tz));
    if (!r) continue;
    // A customer who calls twice in a month is one lead.
    const who = `${monthKey(e.at, tz)}|${e.contactId ?? e.phone ?? e.key}`;
    if (seen.has(who)) continue;
    seen.add(who);
    r.bySource[e.source]++;
    r.leads++;
    if (e.stage && ["booked", "done", "paid"].includes(e.stage)) r.won++;
  }
  for (const d of docs.data ?? []) {
    const r = rows.get(monthKey(d.created_at, tz));
    if (r && d.kind === "quote" && d.status !== "void") r.quotedPence += d.total_pence;
    const p = d.paid_at ? rows.get(monthKey(d.paid_at, tz)) : null;
    if (p && d.kind === "invoice") p.paidPence += d.total_pence;
  }
  for (const x of reviews.data ?? []) {
    const r = rows.get(monthKey(x.created_at, tz));
    if (r) r.reviews++;
  }
  for (const x of calls.data ?? []) {
    const r = rows.get(monthKey(x.created_at, tz));
    if (!r) continue;
    r.missed++;
    if (x.text_sent) r.textedBack++;
  }
  return [...rows.values()];
}
