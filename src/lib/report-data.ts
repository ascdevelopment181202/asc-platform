import "server-only";
import { db, type Client } from "./supabase";
import { clientLabel } from "./clients";
import { env } from "./env";
import { leadEvents, type LeadSource } from "./crm-desk";
import { weekStats, weekPeriod } from "./friday-report";
import { leadTotal, type WeekStats } from "./friday-report-text";
import { getSettings, kvGet, kvSet, mondayOf } from "./seo/store";
import { checkAiVisibility, recentAiChecks } from "./seo/aivis";
import { checkCompetitors, latestCompetitors } from "./seo/places";
import { claudeJson, MODELS, AiUnavailable } from "./seo/ai";
import type { AiCheck, CompetitorCheck, SeoConfig } from "./seo/types";
import { aiScore, readinessScore, type Readiness } from "./report-score";

export type WeekPoint = { week: string; bySource: Record<LeadSource, number>; leads: number; visits: number; callTaps: number; fromSearch: number; fromMaps: number; fromAi: number };
export type Diagnosis = { verdict: string; summary: string; wins: string[]; issues: { title: string; cause: string; fix: string; impact: "high" | "medium" | "low" }[]; next: string[] };

export type ReportData = {
  business: string;
  firstName: string | null;
  period: string;
  generatedAt: string;
  siteUrl: string | null;
  reportUrl: string;
  stats: WeekStats;
  weeks: WeekPoint[];
  funnel: { visitors: number; contacts: number; leads: number; won: number };
  /** Taps and clicks on the website in the last 28 days, by kind (call, whatsapp, email, directions, book, quote, social, form, click). */
  clicks28?: Record<string, number>;
  ai: { score: number | null; measured: { named: number; asked: number } | null; readiness: Readiness[]; readinessScore: number; checks: AiCheck[]; topSources: { host: string; count: number }[]; checkedOn: string | null };
  maps: CompetitorCheck[];
  reviews: { rating: number | null; count: number | null; history: { day: string; count: number | null; rating: number | null }[]; competitorBest: { name: string; reviews: number; rating: number | null } | null };
  site: { speed: number | null; lcp: number | null; indexable: boolean | null; pages: number | null };
  done: string[];
  blogPosts: { title: string; url: string }[];
  diagnosis: Diagnosis | null;
};

const DAY = 86400_000;
const hostOf = (u: string) => {
  try {
    return new URL(u).hostname.replace(/^www\./, "");
  } catch {
    return u;
  }
};

async function fetchText(url: string): Promise<{ ok: boolean; text: string; status: number }> {
  try {
    const res = await fetch(url, { headers: { "user-agent": "Mozilla/5.0 (compatible; ASCReport/1.0; +https://ascdev.tech)" }, signal: AbortSignal.timeout(12_000), cache: "no-store" });
    return { ok: res.ok, status: res.status, text: res.ok ? (await res.text()).slice(0, 600_000) : "" };
  } catch {
    return { ok: false, status: 0, text: "" };
  }
}

/** What AI search tools need to find, trust and quote a local business, checked on the live site. */
async function aiReadiness(c: Client, cfg: SeoConfig, siteUrl: string | null, reviews: { rating: number | null; count: number | null }, postsLast30: number): Promise<Readiness[]> {
  const out: Readiness[] = [];
  if (!siteUrl) return [{ key: "site", label: "Website connected", ok: false, weight: 100, detail: "No website address set, so nothing could be checked." }];
  const [home, robots, llms, sitemap] = await Promise.all([fetchText(siteUrl), fetchText(`${siteUrl}/robots.txt`), fetchText(`${siteUrl}/llms.txt`), fetchText(`${siteUrl}/sitemap.xml`)]);
  const html = home.text;
  const types = [...html.matchAll(/"@type"\s*:\s*"([A-Za-z]+)"/g)].map((m) => m[1]);
  const biz = types.some((t) => /LocalBusiness|HomeAndConstructionBusiness|Plumber|Roofing|Electrician|HousePainter|ProfessionalService|GeneralContractor|Organization/.test(t));
  const noindex = /<meta[^>]+name=["']robots["'][^>]+noindex/i.test(html);
  const blocked = ["GPTBot", "ClaudeBot", "PerplexityBot", "OAI-SearchBot"].filter((b) => new RegExp(`User-agent:\\s*${b}[\\s\\S]*?Disallow:\\s*/\\s*$`, "im").test(robots.text));
  out.push({ key: "index", label: "Site open to Google and AI search", ok: home.ok && !noindex, weight: 18, detail: !home.ok ? `The site didn't load (status ${home.status}).` : noindex ? "The page tells search engines not to index it (noindex). Nothing else matters until this is lifted, which happens when the site moves to its own domain." : "Pages can be indexed." });
  out.push({ key: "schema", label: "Business details in structured data", ok: biz, weight: 14, detail: biz ? "Name, address, phone, area served and services are marked up for machines." : "No LocalBusiness schema found, so AI tools have to guess the basics." });
  out.push({ key: "faq", label: "Answers written the way people ask", ok: types.includes("FAQPage"), weight: 10, detail: types.includes("FAQPage") ? "An FAQ with schema gives AI tools ready-made answers to quote." : "No FAQ schema found." });
  out.push({ key: "llms", label: "AI summary file (llms.txt)", ok: llms.ok && llms.text.length > 200, weight: 8, detail: llms.ok ? "A plain summary of the business for AI assistants is published." : "No llms.txt found." });
  out.push({ key: "bots", label: "AI crawlers allowed", ok: robots.ok ? blocked.length === 0 : true, weight: 8, detail: blocked.length ? `robots.txt blocks ${blocked.join(", ")}.` : "GPTBot, ClaudeBot and PerplexityBot are allowed in." });
  out.push({ key: "sitemap", label: "Sitemap", ok: sitemap.ok && sitemap.text.includes("<url"), weight: 5, detail: sitemap.ok ? "A sitemap lists the pages for crawlers." : "No sitemap found." });
  out.push({ key: "fresh", label: "Fresh content", ok: postsLast30 >= 4, weight: 12, detail: postsLast30 ? `${postsLast30} new blog post${postsLast30 === 1 ? "" : "s"} in the last 30 days. AI tools favour sites that keep publishing; 8 a month is the target.` : "No new posts in the last 30 days." });
  const strong = (reviews.count ?? 0) >= 25 && (reviews.rating ?? 0) >= 4.5;
  out.push({ key: "reviews", label: "Review strength", ok: strong, weight: 15, detail: reviews.count != null ? `${reviews.count} Google reviews${reviews.rating ? ` at ${reviews.rating} stars` : ""}. AI answers lean heavily on review count and rating when picking who to recommend.` : "Google reviews not read yet." });
  out.push({ key: "profile", label: "Google Business Profile managed", ok: !!(c.gbp_reviews_path || cfg.placeId), weight: 10, detail: c.gbp_reviews_path ? "Connected through Google's API." : cfg.placeId ? "Listing found and watched for reviews. Posting and replies switch on when Google approves API access." : "Listing not found yet." });
  return out;
}

/** Everything the weekly report shows. Refreshes AI and Maps checks when they're more than 6 days old. */
export async function gatherReport(c: Client, now = new Date(), opts: { refresh?: boolean; diagnose?: boolean } = {}): Promise<ReportData> {
  const s = await getSettings(c.id);
  const cfg: SeoConfig = s?.config ?? {};
  const siteUrl = (cfg.blog?.siteUrl || (cfg.domain ? `https://${cfg.domain}` : "")).replace(/\/$/, "") || null;
  const since84 = new Date(now.getTime() - 84 * DAY).toISOString();
  const since28 = new Date(now.getTime() - 28 * DAY).toISOString();

  // Keep AI and Maps checks no more than a week old.
  if (opts.refresh !== false && s) {
    const [ai, maps] = await Promise.all([recentAiChecks(c.id, 1), latestCompetitors(c.id)]);
    const stale = (d?: string | null) => !d || now.getTime() - new Date(`${d}T12:00:00Z`).getTime() > 6 * DAY;
    await Promise.all([
      stale(ai[0]?.checked_on) ? checkAiVisibility(c.id, cfg).catch(() => null) : null,
      stale(maps[0]?.checkedOn) ? checkCompetitors(c.id, cfg).catch(() => null) : null,
    ]);
  }

  const [stats, events, siteEvents, aiChecks, maps, history, changes, posts, won] = await Promise.all([
    weekStats(c, now),
    leadEvents(c, since84, now.toISOString()),
    db().from("seo_events").select("day, kind, source, count").eq("client_id", c.id).gte("day", since84.slice(0, 10)).limit(10000).returns<{ day: string; kind: string; source: string; count: number }[]>(),
    recentAiChecks(c.id, 60),
    latestCompetitors(c.id),
    db().from("google_rating_history").select("day, rating, review_count").eq("client_id", c.id).order("day").limit(400).returns<{ day: string; rating: number | null; review_count: number | null }[]>(),
    db().from("seo_changes").select("summary").eq("client_id", c.id).is("undone_at", null).gte("created_at", new Date(now.getTime() - 7 * DAY).toISOString()).order("created_at", { ascending: false }).limit(20).returns<{ summary: string }[]>(),
    db().from("blog_posts").select("title, slug, published_at").eq("client_id", c.id).eq("status", "live").gte("published_at", since28).order("published_at", { ascending: false }).returns<{ title: string; slug: string; published_at: string }[]>(),
    db().from("contacts").select("id", { count: "exact", head: true }).eq("client_id", c.id).in("stage", ["booked", "done", "paid"]).gte("stage_changed_at", since28),
  ]);

  // 12 weeks, Monday to Sunday. mondayOf takes a Date or a bare yyyy-mm-dd, so trim timestamps.
  const wk = (v: Date | string) => mondayOf(typeof v === "string" ? v.slice(0, 10) : v);
  const weeks = new Map<string, WeekPoint>();
  for (let i = 11; i >= 0; i--) {
    const w = mondayOf(new Date(now.getTime() - i * 7 * DAY));
    weeks.set(w, { week: w, bySource: { website: 0, missed_call: 0, text: 0, facebook: 0, instagram: 0, booking: 0, customer: 0, other: 0 }, leads: 0, visits: 0, callTaps: 0, fromSearch: 0, fromMaps: 0, fromAi: 0 });
  }
  for (const e of events) {
    const w = weeks.get(wk(e.at));
    if (!w) continue;
    w.bySource[e.source]++;
    w.leads++;
  }
  for (const e of siteEvents.data ?? []) {
    const w = weeks.get(wk(e.day));
    if (!w) continue;
    if (e.kind === "view") {
      w.visits += e.count;
      if (e.source === "search") w.fromSearch += e.count;
      if (e.source === "maps") w.fromMaps += e.count;
      if (e.source === "ai") w.fromAi += e.count;
    }
    if (e.kind === "call") w.callTaps += e.count;
  }
  const since28day = since28.slice(0, 10);
  const clicks28: Record<string, number> = {};
  for (const e of siteEvents.data ?? []) if (e.kind !== "view" && e.day >= since28day) clicks28[e.kind] = (clicks28[e.kind] ?? 0) + e.count;
  const last4 = [...weeks.values()].slice(-4);
  const funnel = { visitors: last4.reduce((n, w) => n + w.visits, 0), contacts: last4.reduce((n, w) => n + w.callTaps + w.bySource.website + w.bySource.text + w.bySource.missed_call + w.bySource.booking + w.bySource.facebook + w.bySource.instagram, 0) + (clicks28.whatsapp ?? 0) + (clicks28.email ?? 0), leads: last4.reduce((n, w) => n + w.leads, 0), won: won.count ?? 0 };

  const lastDay = aiChecks[0]?.checked_on ?? null;
  const latest = aiChecks.filter((x) => x.checked_on === lastDay);
  const srcCounts = new Map<string, number>();
  for (const ch of latest) for (const so of ch.sources) srcCounts.set(hostOf(so.url), (srcCounts.get(hostOf(so.url)) ?? 0) + 1);
  const reviews = { rating: c.google_rating != null ? Number(c.google_rating) : null, count: c.google_review_count };
  const readiness = await aiReadiness(c, cfg, siteUrl, reviews, posts.data?.length ?? 0);
  const measured = latest.length ? { named: latest.filter((x) => x.named).length, asked: latest.length } : null;
  const rScore = readinessScore(readiness);
  const rival = maps.flatMap((m) => m.top.filter((t) => !t.isClient && t.reviews)).sort((a, b) => (b.reviews ?? 0) - (a.reviews ?? 0))[0];

  const data: ReportData = {
    business: clientLabel(c),
    firstName: c.first_name,
    period: weekPeriod(c, now),
    generatedAt: now.toISOString(),
    siteUrl,
    reportUrl: `${env.appUrl}/m/${c.dashboard_token}/report`,
    stats,
    weeks: [...weeks.values()],
    funnel,
    clicks28,
    ai: { score: aiScore(measured, rScore), measured, readiness, readinessScore: rScore, checks: latest, topSources: [...srcCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([host, count]) => ({ host, count })), checkedOn: lastDay },
    maps,
    reviews: { ...reviews, history: (history.data ?? []).map((h) => ({ day: h.day, count: h.review_count, rating: h.rating != null ? Number(h.rating) : null })), competitorBest: rival ? { name: rival.name, reviews: rival.reviews ?? 0, rating: rival.rating ?? null } : null },
    site: { speed: s?.state?.speed?.mobile ?? null, lcp: s?.state?.speed?.lcp ?? null, indexable: readiness.find((r) => r.key === "index")?.ok ?? null, pages: s?.state?.crawl?.pages ?? null },
    done: (changes.data ?? []).map((x) => x.summary),
    blogPosts: (posts.data ?? []).slice(0, 8).map((p) => ({ title: p.title, url: `${siteUrl ?? ""}/blog/${p.slug}` })),
    diagnosis: null,
  };
  if (opts.diagnose !== false) data.diagnosis = await diagnose(c.id, data, now);
  return data;
}

/** A plain-English read of the numbers: what's working, what isn't, why, and what we do next. Cached for the week. */
async function diagnose(clientId: string, d: ReportData, now: Date): Promise<Diagnosis | null> {
  const key = `report-diagnosis:v2:${clientId}:${mondayOf(now)}:${d.stats.cur.enquiries}-${d.stats.cur.reviews}-${d.ai.measured?.named ?? "x"}`;
  const cached = await kvGet<Diagnosis>(key).catch(() => null);
  if (cached) return cached;
  const facts = {
    business: d.business,
    period: d.period,
    thisWeek: d.stats.cur,
    lastWeek: d.stats.prev,
    leadsThisWeek: leadTotal(d.stats.cur),
    leadsLastWeek: leadTotal(d.stats.prev),
    weeklyLeads12: d.weeks.map((w) => w.leads),
    weeklyVisits12: d.weeks.map((w) => w.visits),
    funnel28: d.funnel,
    aiVisibility: { score: d.ai.score, named: d.ai.measured, readinessScore: d.ai.readinessScore, failing: d.ai.readiness.filter((r) => !r.ok).map((r) => `${r.label}: ${r.detail}`), sourcesAiUsed: d.ai.topSources },
    maps: d.maps.map((m) => ({ search: m.query, position: m.clientRank, leader: m.top[0] ? `${m.top[0].name} (${m.top[0].reviews ?? 0} reviews)` : null })),
    reviews: { count: d.reviews.count, rating: d.reviews.rating, newThisWeek: d.stats.cur.reviews, bestCompetitor: d.reviews.competitorBest },
    site: d.site,
    workDone: d.done,
    blogPosts: d.blogPosts.map((b) => b.title),
  };
  try {
    const out = await claudeJson<Diagnosis>({
      clientId,
      purpose: "weekly report diagnosis",
      model: MODELS.write(),
      maxTokens: 2500,
      system: [
        "You are a senior local SEO and growth analyst at ASC Development writing the diagnosis section of a weekly client report for a UK trades business owner.",
        "Be specific, evidence-led and plain. Every claim must come from the data given. Quote the actual numbers. Never invent figures, causes you can't see, or competitor facts.",
        "Where data is missing or too new to judge (a site that only started tracking this week), say so plainly instead of guessing.",
        "UK English. No em dashes. No jargon without a short explanation. Short sentences.",
      ].join("\n"),
      user: `Data: ${JSON.stringify(facts)}\n\nReturn {"verdict": "one short line, e.g. 'Strong week for leads, AI visibility held back by the site being unindexed'", "summary": "2 to 3 short sentences, under 60 words, on how the week went and why", "wins": ["2 to 3 things that went well, with numbers, under 15 words each"], "issues": [{"title": "short", "cause": "one or two sentences, from the data", "fix": "one sentence: what ASC will do or what the owner should do", "impact": "high|medium|low"}] (3 to 4 issues, most important first), "next": ["3 to 5 specific actions for next week, most valuable first"]}`,
    });
    if (out?.verdict) {
      await kvSet(key, out).catch(() => null);
      return out;
    }
  } catch (err) {
    if (!(err instanceof AiUnavailable)) console.error("report diagnosis failed", err instanceof Error ? err.message : err);
  }
  return null;
}
