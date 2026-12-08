import "server-only";
import { db, type Client, type Task } from "@/lib/supabase";
import { clientLabel } from "@/lib/clients";
import { googleEnabled, seoEnv } from "@/lib/env";
import { googleAccount } from "@/lib/google";
import type { GoogleReview } from "@/lib/google-reviews";
import { allSettings, kvGet, listActions, weeklyMetrics } from "@/lib/seo/store";
import type { SeoAction, WeekPoint } from "@/lib/seo/types";
import type { GbpWeek } from "@/lib/seo/gbp";
import { scanStatus } from "@/lib/gbp/scan";
import { dataBlocked } from "@/lib/gbp/dataforseo";

/** Link-building cards wait for the weekly outreach batch instead of asking Ayush to email people one by one. */
export const LINK_KINDS = ["link_outreach", "mention_link", "citations", "link_gap", "sponsor_link"];

/** One thing that needs Ayush, whatever it came from. Sorted by what it's worth, problems first. */
export type TodayItem =
  | { kind: "seo"; id: string; client: string; clientId: string; title: string; why: string; value: number; state: "ready" | "write" | "manual" | "failed"; minutes?: number; alert: boolean; links: boolean }
  | { kind: "review"; id: string; client: string; clientId: string; reviewer: string; rating: number | null; comment: string | null; draft: string | null; at: string; value: number; alert: boolean }
  | { kind: "task"; id: string; client: string | null; title: string; due: string | null; value: number; alert: boolean };

export type Health = "good" | "watch" | "act";
export type ClientRow = {
  id: string;
  name: string;
  status: Client["status"];
  health: Health;
  note: string;
  clicks: { now: number; before: number } | null;
  calls: { now: number; before: number } | null;
  reviews: number | null;
  rating: number | null;
  open: number;
  linked: { gsc: boolean; gbp: boolean };
  lastRun: string | null;
};

/** One piece of this week's content and where it is. */
export type ContentPiece = { client: string; clientId: string; kind: "page" | "post"; title: string; state: "Writing" | "Ready to approve" | "Going live" | "Live" | "Published" | "Scheduled"; url?: string };

export type Problem = { text: string; href?: string; action?: string };

const firstSentence = (s: string) => (s.match(/^.*?[.!?](\s|$)/)?.[0] ?? s).trim();
const sum4 = (rows: number[]) => rows.reduce((n, x) => n + x, 0);

function seoItem(a: SeoAction, name: string): TodayItem {
  const d = a.draft;
  const state = a.status === "failed" ? "failed" : d?.needsAi ? "write" : !d || d.target === "manual" ? "manual" : "ready";
  return { kind: "seo", id: a.id, client: name, clientId: a.client_id, title: a.summary, why: firstSentence(a.detail?.evidence?.why ?? ""), value: Math.round(a.detail?.gain?.gbp ?? 0), state, minutes: d?.minutes, alert: !!a.detail?.alert || a.status === "failed", links: LINK_KINDS.includes(a.kind) };
}

export async function today() {
  const settings = seoEnv.on() ? await allSettings() : [];
  const [{ data: clients }, { data: tasks }, actions, { data: reviews }, account, linkLast, blocked, skipped] = await Promise.all([
    db().from("clients").select("*").neq("status", "cancelled").returns<Client[]>(),
    db().from("tasks").select("*").is("done_at", null).order("due_at", { ascending: true, nullsFirst: false }).returns<Task[]>(),
    seoEnv.on() ? listActions({ statuses: ["new", "failed"], limit: 300 }).catch(() => [] as SeoAction[]) : Promise.resolve([] as SeoAction[]),
    db().from("google_reviews").select("*").is("reply", null).gte("created_at", new Date(Date.now() - 45 * 86_400_000).toISOString()).order("created_at", { ascending: false }).limit(40).returns<GoogleReview[]>(),
    googleEnabled() ? googleAccount().catch(() => null) : Promise.resolve(null),
    kvGet<{ at: string; linked: string[]; unmatched: string[]; error?: string }>("autolink:last"),
    seoEnv.on() ? dataBlocked().catch(() => null) : Promise.resolve(null),
    kvGet<string[]>("today:skipped_reviews"),
  ]);
  const skip = new Set(skipped ?? []);
  const byId = new Map((clients ?? []).map((c) => [c.id, c]));
  const name = (id: string | null) => (id && byId.get(id) ? clientLabel(byId.get(id)!) : "");

  // Reviews the SEO inbox already holds as a reply card aren't listed twice.
  const reviewCards = new Set(actions.filter((a) => a.draft?.target === "review").map((a) => a.draft?.note));
  const items: TodayItem[] = [
    ...actions.filter((a) => byId.has(a.client_id)).map((a) => seoItem(a, name(a.client_id))),
    ...(reviews ?? []).filter((r) => byId.has(r.client_id) && !reviewCards.has(r.id) && !r.auto_reply_at && !skip.has(r.id)).map((r): TodayItem => ({
      kind: "review", id: r.id, client: name(r.client_id), clientId: r.client_id, reviewer: r.reviewer_name ?? "A customer", rating: r.rating, comment: r.comment, draft: r.draft_reply, at: r.created_at,
      // An unanswered bad review costs more than any one fix, so it goes near the top.
      value: (r.rating ?? 5) <= 3 ? 5000 : 400, alert: (r.rating ?? 5) <= 3,
    })),
    ...(tasks ?? []).filter((t) => !t.due_at || Date.parse(t.due_at) < Date.now() + 86_400_000).map((t): TodayItem => ({ kind: "task", id: t.id, client: name(t.client_id) || null, title: t.title, due: t.due_at, value: 300, alert: !!t.due_at && Date.parse(t.due_at) < Date.now() })),
  ];
  items.sort((a, b) => Number(b.alert) - Number(a.alert) || b.value - a.value);

  // Problems: only things that stop the background work. Everything healthy stays out of sight.
  const problems: Problem[] = [];
  if (googleEnabled() && !account) problems.push({ text: "Google isn't connected, so Search Console, profile numbers and reviews have stopped.", href: "/admin/google/start", action: "Connect Google" });
  if (linkLast?.error) problems.push({ text: `Google refused part of the daily check: ${linkLast.error}` });
  if (blocked) problems.push({ text: blocked, href: "https://app.dataforseo.com/", action: "Open DataForSEO" });

  const sByClient = new Map(settings.map((s) => [s.client_id, s]));
  const rows: ClientRow[] = await Promise.all(
    (clients ?? []).filter((c) => sByClient.has(c.id) || c.status === "live").map(async (c): Promise<ClientRow> => {
      const s = sByClient.get(c.id);
      const [site, gbp, scan] = s ? await Promise.all([weeklyMetrics<WeekPoint>(c.id, "site", 8).catch(() => []), weeklyMetrics<GbpWeek>(c.id, "gbp", 8).catch(() => []), scanStatus(c.id).catch(() => null)]) : [[], [], null];
      const clicks = site.length >= 2 ? { now: sum4(site.slice(-4).map((w) => w.data.clicks)), before: sum4(site.slice(-8, -4).map((w) => w.data.clicks)) } : null;
      const calls = gbp.length >= 2 ? { now: sum4(gbp.slice(-4).map((w) => w.data.calls)), before: sum4(gbp.slice(-8, -4).map((w) => w.data.calls)) } : null;
      const open = items.filter((i) => "clientId" in i && i.clientId === c.id && !(i.kind === "seo" && (i.links || i.state === "write"))).length;
      const linked = { gsc: !!s?.config.gscProperty, gbp: !!s?.config.gbpLocation };
      if (scan?.state === "failed") problems.push({ text: `${clientLabel(c)}: the map ranking scan failed. ${scan.message ?? ""}`.trim(), href: `/admin/gbp/${c.id}`, action: "Open" });
      const falling = (m: { now: number; before: number } | null) => !!m && m.before >= 8 && m.now < m.before * 0.75;
      const health: Health = !s?.enabled ? "watch" : falling(clicks) || falling(calls) ? "act" : !linked.gsc || !linked.gbp ? "watch" : "good";
      const note = !s ? "SEO isn't set up" : !s.enabled ? "SEO is switched off" : falling(clicks) ? "Clicks from Google are falling" : falling(calls) ? "Calls from the profile are falling" : !linked.gsc && !linked.gbp ? "Waiting for Google access" : !linked.gsc ? "No Search Console yet" : !linked.gbp ? "No Business Profile yet" : "On track";
      return { id: c.id, name: clientLabel(c), status: c.status, health, note, clicks, calls, reviews: c.google_review_count ?? null, rating: c.google_rating ?? null, open, linked, lastRun: s?.last_run_on ?? null };
    }),
  );
  // This week's content: planned pages and blog posts, so the writing is visible, not just the approvals.
  const monday = (() => {
    const d = new Date();
    const day = (d.getUTCDay() + 6) % 7;
    d.setUTCDate(d.getUTCDate() - day);
    d.setUTCHours(0, 0, 0, 0);
    return d.toISOString();
  })();
  const content: ContentPiece[] = [];
  if (settings.length) {
    const ids = settings.map((x) => x.client_id);
    const [{ data: pagesThisWeek }, { data: posts }] = await Promise.all([
      db().from("seo_actions").select("id, client_id, kind, status, summary, draft, apply, detail, created_at, applied_at").in("client_id", ids).in("kind", ["new_page", "cost_guide", "comparison"]).or(`created_at.gte.${monday},applied_at.gte.${monday}`).returns<(Pick<SeoAction, "id" | "client_id" | "kind" | "status" | "summary" | "draft" | "apply" | "detail" | "created_at" | "applied_at">)[]>(),
      db().from("blog_posts").select("client_id, slug, title, published_at, status").in("client_id", ids).gte("published_at", monday).order("published_at").returns<{ client_id: string; slug: string; title: string; published_at: string; status: string }[]>(),
    ]);
    for (const a of pagesThisWeek ?? []) {
      if (!byId.has(a.client_id) || a.status === "dismissed") continue;
      const state: ContentPiece["state"] = a.status === "applied" || a.status === "done" ? "Live" : a.status === "approved" ? "Going live" : a.draft?.needsAi ? "Writing" : "Ready to approve";
      const page = a.draft?.page ?? a.detail?.evidence?.page;
      const domain = sByClient.get(a.client_id)?.config.domain;
      const title = a.summary.replace(/^Create an? /, "").replace(/^Build a page for /, "").replace(/ page:.*$/, "").replace(/: Google shows.*$/, "");
      content.push({ client: name(a.client_id), clientId: a.client_id, kind: "page", title, state, url: state === "Live" && page && domain ? `https://${domain}${page}` : a.apply?.previewUrl });
    }
    for (const p of posts ?? []) {
      if (!byId.has(p.client_id) || p.status !== "live") continue;
      const blog = sByClient.get(p.client_id)?.config.blog;
      const base = (blog?.siteUrl || (sByClient.get(p.client_id)?.config.domain ? `https://${sByClient.get(p.client_id)?.config.domain}` : "")).replace(/\/$/, "");
      const future = Date.parse(p.published_at) > Date.now();
      content.push({ client: name(p.client_id), clientId: p.client_id, kind: "post", title: p.title, state: future ? "Scheduled" : "Published", url: base && !future ? `${base}/blog/${p.slug}` : undefined });
    }
  }

  const rank: Record<Health, number> = { act: 0, watch: 1, good: 2 };
  rows.sort((a, b) => rank[a.health] - rank[b.health] || b.open - a.open || a.name.localeCompare(b.name));

  // Approve = finished work, one click. Jobs = only a person can do it, five at most. The rest waits quietly.
  const approve = items.filter((i) => (i.kind === "seo" && !i.links && (i.state === "ready" || i.state === "failed")) || i.kind === "review");
  const jobsAll = items.filter((i) => (i.kind === "seo" && !i.links && i.state === "manual") || i.kind === "task");
  const writing = items.filter((i) => i.kind === "seo" && !i.links && i.state === "write").length;
  const links = items.filter((i) => i.kind === "seo" && i.links).length;
  return { approve, jobs: jobsAll.slice(0, 5), jobsWaiting: Math.max(0, jobsAll.length - 5), writing, links, content, problems, rows, account, linkLast };
}
