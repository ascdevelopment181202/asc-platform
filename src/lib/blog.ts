import "server-only";
import { env } from "./env";
import { db, type Client } from "./supabase";
import { notifyClient } from "./push";
import { clientLabel } from "./clients";
import { bookingUrl } from "./crm";
import { cleanBody, slugify, type BlogPost, type BlogSite } from "./blog-html";
import { claudeJson, MODELS } from "./seo/ai";
import { getLatest, getSettings, logChange } from "./seo/store";
import type { SeoConfig } from "./seo/types";

export const BLOG_FIELDS = "slug, title, description, body_html, published_at";

/** The look and links for a client's blog, from their SEO settings. Null when the blog is off. */
export async function blogSiteForToken(token: string): Promise<{ site: BlogSite; clientId: string } | null> {
  if (!/^[0-9a-f]{16}$/.test(token)) return null;
  const { data: s } = await db().from("seo_settings").select("client_id, config, tracking_token").eq("tracking_token", token).maybeSingle<{ client_id: string; config: SeoConfig; tracking_token: string }>();
  if (!s?.config?.blog?.enabled) return null;
  const { data: c } = await db().from("clients").select("*").eq("id", s.client_id).maybeSingle<Client>();
  if (!c) return null;
  return { site: blogSite(c, s.config, s.tracking_token), clientId: c.id };
}

export function blogSite(c: Client, cfg: SeoConfig, token: string): BlogSite {
  const b = cfg.blog ?? {};
  const t = b.theme ?? {};
  const siteUrl = (b.siteUrl || `https://${cfg.domain ?? ""}`).replace(/\/$/, "");
  const towns = cfg.towns ?? [];
  return {
    business: cfg.facts?.businessName || clientLabel(c),
    siteUrl,
    token,
    appUrl: env.appUrl,
    phone: b.cta?.phone ?? cfg.facts?.phone,
    quoteUrl: b.cta?.quoteUrl ?? "/#contact",
    bookingUrl: b.cta?.bookingUrl ?? (c.booking_enabled ? bookingUrl(c, env.appUrl) : undefined),
    area: towns.length ? `${towns[0]} and the surrounding area` : undefined,
    logo: t.logo,
    ink: t.ink ?? "#111111",
    accent: t.accent ?? "#2a78d6",
    paper: t.paper ?? "#fbf9f5",
    font: t.font ?? "system-ui",
    fontUrl: t.fontUrl,
  };
}

export async function livePosts(clientId: string, limit = 100): Promise<BlogPost[]> {
  const { data } = await db().from("blog_posts").select(BLOG_FIELDS).eq("client_id", clientId).eq("status", "live").lte("published_at", new Date().toISOString()).order("published_at", { ascending: false }).limit(limit).returns<BlogPost[]>();
  return data ?? [];
}

type Draft = { title: string; description: string; topic: string; html: string };

/**
 * Writes one post with Claude from the client's own facts, saves it live, logs it for the weekly report and pings the owner.
 * Returns what happened, for the cron log. Throws only on a database error.
 */
/** Question-style and long searches from Search Console, most shown first, that no past post title already covers. */
async function searchedQuestions(clientId: string, pastTitles: string[]): Promise<string[]> {
  const snap = await getLatest<{ rows: { key: string; impressions: number }[] }>(clientId, "query_rows").catch(() => null);
  const isQ = (q: string) => /^(who|what|how|why|when|where|can|do|does|is|are|should|which|will)\b/i.test(q) || /\b(cost|price|best|vs|worth|long|often)\b/i.test(q) || q.split(/\s+/).length >= 5;
  return (snap?.rows ?? [])
    .filter((r) => r.impressions >= 3 && isQ(r.key) && !pastTitles.some((t) => r.key.split(/\s+/).filter((w) => w.length > 3).every((w) => t.includes(w.toLowerCase()))))
    .sort((a, b) => b.impressions - a.impressions)
    .slice(0, 8)
    .map((r) => `${r.key} (${r.impressions} impressions)`);
}

export async function publishNextPost(clientId: string): Promise<string> {
  const s = await getSettings(clientId);
  const cfg = s?.config;
  if (!s || !cfg?.blog?.enabled) return "blog off";
  const { data: c } = await db().from("clients").select("*").eq("id", clientId).maybeSingle<Client>();
  if (!c) return "no client";
  const site = blogSite(c, cfg, s.tracking_token);
  const { data: past } = await db().from("blog_posts").select("title, topic, slug").eq("client_id", clientId).order("published_at", { ascending: false }).limit(60).returns<{ title: string; topic: string | null; slug: string }[]>();
  const done = past ?? [];
  const facts = cfg.facts ?? {};
  const month = new Date().toLocaleDateString("en-GB", { month: "long", timeZone: "Europe/London" });
  const nextTopic = (cfg.blog?.topics ?? []).find((t) => !done.some((d) => (d.topic ?? "").toLowerCase() === t.toLowerCase()));
  // When the list runs out, write for questions people already search and find the site for, so posts pull in real traffic.
  const searched = nextTopic ? [] : await searchedQuestions(clientId, done.map((d) => d.title.toLowerCase()));

  const draft = await claudeJson<Draft>({
    clientId,
    purpose: "blog post",
    model: MODELS.write(),
    maxTokens: 6000,
    system: [
      `You write blog posts for ${site.business}, a local ${cfg.trade ?? "trade"} business in the UK, for their own website.`,
      "Write for homeowners and landlords nearby who are deciding whether to get a job done. Plain, helpful, specific, UK English, no fluff, no hype, no em dashes.",
      "Use only the facts given below about the business. Never invent prices, years trading, awards, guarantees, team members, customer names, statistics or reviews. General know-how about the trade is fine.",
      "Answer the question in the first two sentences, then go deeper, so AI search tools can quote it. Use h2 subheadings that are real questions people search for, short paragraphs, and one list where it helps.",
      "Name the local towns naturally where they fit, never as a list stuffed into a sentence.",
      `End with a short paragraph inviting the reader to get a free quote, linking to <a href="/#contact">get a free quote</a>.`,
      "Allowed tags in html: p, h2, h3, ul, ol, li, strong, em, a, blockquote. No h1, no images, no inline styles.",
    ].join("\n"),
    user: [
      `Business facts (all you may state about the business): ${JSON.stringify({ name: site.business, phone: facts.phone, email: facts.email, address: facts.address, about: facts.about, accreditations: facts.accreditations, guarantees: facts.guarantees, priceRanges: facts.priceRanges, team: facts.team })}`,
      `Services: ${(cfg.services ?? []).join(", ")}`,
      `Towns covered: ${(cfg.towns ?? []).join(", ")}`,
      `It is ${month}.`,
      done.length ? `Already published (pick a clearly different topic and angle): ${done.map((d) => d.title).join(" | ")}` : "This is the first post.",
      nextTopic ? `Write about: ${nextTopic}` : searched.length ? `Answer one of these questions people search on Google and already find this site for (pick the one with the most searches that isn't covered yet; the post's title should match it closely): ${searched.join(" | ")}` : "Pick the most useful topic for someone in the area thinking about one of these services this time of year.",
      `Length: 700 to 1000 words.`,
      `Return {"title": "under 65 characters, natural, includes a service and ideally a town", "description": "meta description, 140 to 155 characters", "topic": "two to five word topic label", "html": "the article body"}`,
    ].join("\n\n"),
  });
  if (!draft?.title || !draft.html) return "AI gave no usable post";

  let slug = slugify(draft.title) || `post-${Date.now()}`;
  if (done.some((d) => d.slug === slug)) slug = `${slug}-${new Date().toISOString().slice(0, 10)}`;
  const body = cleanBody(draft.html, site.siteUrl);
  if (body.replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length < 300) return "AI post too short, skipped";
  const title = draft.title.replace(/\s*[—–]\s*/g, ", ").slice(0, 120);
  const description = draft.description.replace(/\s*[—–]\s*/g, ", ").slice(0, 300);

  const { error } = await db().from("blog_posts").insert({ client_id: clientId, slug, title, description, body_html: body, topic: draft.topic?.slice(0, 80) ?? nextTopic ?? null });
  if (error) throw error;
  const url = `${site.siteUrl}/blog/${slug}`;
  await logChange({ clientId, target: "site", summary: `New blog post: ${title}`, after: { url }, undo: { type: "none" }, auto: true }).catch(() => null);
  await notifyClient(clientId, { title: "New blog post live on your website", body: title, url });
  return `published ${url}`;
}
