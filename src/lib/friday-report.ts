import "server-only";
import { env } from "./env";
import { db, type Client } from "./supabase";
import { clientLabel } from "./clients";
import { sendEmail } from "./email";
import { pingOwner } from "./owner-ping";
import { fridayHeadline, type WeekStats } from "./friday-report-text";

export type { WeekStats } from "./friday-report-text";

const DAY = 86400_000;
const head = { count: "exact" as const, head: true };

/** One 7-day window of everything we can count for a client. Reads only. */
async function windowStats(c: Client, from: Date, to: Date) {
  const a = from.toISOString();
  const b = to.toISOString();
  const dayA = a.slice(0, 10);
  const dayB = b.slice(0, 10);
  const q = (table: string) => db().from(table).select("id", head).eq("client_id", c.id).gte("created_at", a).lt("created_at", b);
  const [enquiries, missed, textedBack, messages, booked, reviews, requests, events, changes] = await Promise.all([
    q("enquiries"),
    q("calls"),
    q("calls").eq("text_sent", true),
    q("replies"),
    q("appointments").neq("status", "cancelled"),
    db().from("google_reviews").select("rating, reviewer_name, comment, created_at").eq("client_id", c.id).gte("created_at", a).lt("created_at", b).order("created_at", { ascending: false }).limit(50).returns<{ rating: number | null; reviewer_name: string | null; comment: string | null; created_at: string }[]>(),
    q("jobs"),
    db().from("seo_events").select("kind, source, count").eq("client_id", c.id).gte("day", dayA).lt("day", dayB).limit(5000).returns<{ kind: string; source: string; count: number }[]>(),
    db().from("seo_changes").select("summary, target, created_at").eq("client_id", c.id).is("undone_at", null).gte("created_at", a).lt("created_at", b).order("created_at", { ascending: false }).limit(20).returns<{ summary: string; target: string; created_at: string }[]>(),
  ]);
  const ev = events.data ?? [];
  const sum = (kind: string, source?: string) => ev.filter((e) => e.kind === kind && (!source || e.source === source)).reduce((n, e) => n + e.count, 0);
  return {
    enquiries: enquiries.count ?? 0,
    missedCalls: missed.count ?? 0,
    textedBack: textedBack.count ?? 0,
    messages: messages.count ?? 0,
    booked: booked.count ?? 0,
    reviews: reviews.data ?? [],
    reviewRequests: requests.count ?? 0,
    visits: sum("view"),
    callTaps: sum("call"),
    fromSearch: sum("view", "search"),
    fromMaps: sum("view", "maps"),
    fromAi: sum("view", "ai"),
    fromSocial: sum("view", "social"),
    changes: (changes.data ?? []).map((x) => x.summary),
  };
}

/** This week against last week, plus the newest leads by name. */
export async function weekStats(c: Client, now = new Date()): Promise<WeekStats> {
  const [cur, prev, leads] = await Promise.all([
    windowStats(c, new Date(now.getTime() - 7 * DAY), now),
    windowStats(c, new Date(now.getTime() - 14 * DAY), new Date(now.getTime() - 7 * DAY)),
    db().from("enquiries").select("name, service, postcode, created_at").eq("client_id", c.id).gte("created_at", new Date(now.getTime() - 7 * DAY).toISOString()).order("created_at", { ascending: false }).limit(10).returns<{ name: string; service: string | null; postcode: string | null; created_at: string }[]>(),
  ]);
  return {
    cur: { ...cur, reviews: cur.reviews.length },
    prev: { ...prev, reviews: prev.reviews.length },
    newReviews: cur.reviews.slice(0, 5),
    leads: leads.data ?? [],
    done: cur.changes,
    rating: c.google_rating,
    reviewCount: c.google_review_count,
  };
}

export const reportLink = (c: Pick<Client, "dashboard_token">) => `${env.appUrl}/m/${c.dashboard_token}/report`;

/** Friday 9am: the week in one message on the owner's WhatsApp (or by text), and the same by email. Never throws. */
export async function sendFridayReport(c: Client, now = new Date()): Promise<string> {
  const s = await weekStats(c, now);
  const headline = fridayHeadline(s);
  const url = reportLink(c);
  const ping = await pingOwner(c, { title: "Your weekly report is ready", body: headline, url });
  let emailed = false;
  if (c.email) {
    const n = (v: number, was: number) => `${v}${was !== v ? ` (last week ${was})` : ""}`;
    const lines = [
      `Hi ${c.first_name ?? "there"},`,
      "",
      "Here is your week.",
      "",
      "**Leads**",
      "",
      `- Quote requests from the website: ${n(s.cur.enquiries, s.prev.enquiries)}`,
      `- Missed calls texted back: ${n(s.cur.textedBack, s.prev.textedBack)}`,
      `- Texts from customers: ${n(s.cur.messages, s.prev.messages)}`,
      `- Appointments booked: ${n(s.cur.booked, s.prev.booked)}`,
      "",
      "**Website**",
      "",
      `- Visitors: ${n(s.cur.visits, s.prev.visits)}`,
      `- Taps on your phone number: ${n(s.cur.callTaps, s.prev.callTaps)}`,
      `- Came from Google search: ${s.cur.fromSearch}, Google Maps: ${s.cur.fromMaps}, AI tools like ChatGPT: ${s.cur.fromAi}`,
      "",
      "**Reviews**",
      "",
      `- New Google reviews: ${n(s.cur.reviews, s.prev.reviews)}`,
      `- Review requests sent: ${s.cur.reviewRequests}`,
      ...(s.reviewCount ? [`- Total: ${s.reviewCount} reviews${s.rating ? `, ${s.rating} stars` : ""}`] : []),
      "",
      ...(s.done.length ? ["**What we did this week**", "", ...s.done.slice(0, 8).map((d) => `- ${d}`), ""] : []),
      `The full report: ${url}`,
      "",
      "Any questions, just reply.",
      "",
      "Ayush",
      "ASC Development",
    ];
    try {
      await sendEmail({ to: c.email, subject: `Your weekly report: ${headline}`, text: lines.join("\n"), replyTo: env.adminEmail });
      emailed = true;
    } catch (err) {
      console.error("Friday report email failed", c.id, err instanceof Error ? err.message : err);
    }
  }
  return `friday report ${clientLabel(c)}: ${ping.ok ? ping.channel : `no ping (${ping.error ?? "off"})`}${emailed ? ", emailed" : ""}`;
}
