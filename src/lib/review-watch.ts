import "server-only";
import { db, type Client } from "./supabase";
import { notifyClient } from "./push";
import { seoEnv } from "./env";
import { getSettings, saveConfig } from "./seo/store";
import { clientLabel } from "./clients";

type PlaceReview = { name: string; rating?: number; publishTime?: string; text?: { text?: string }; originalText?: { text?: string }; authorAttribution?: { displayName?: string } };

const key = () => seoEnv.googleKey() || process.env.GOOGLE_PLACES_API_KEY || null;

async function places<T>(path: string, init: { method?: string; body?: unknown; fields: string }): Promise<T> {
  const k = key();
  if (!k) throw new Error("No Google API key");
  const res = await fetch(`https://places.googleapis.com/v1/${path}`, {
    method: init.method ?? "GET",
    headers: { "X-Goog-Api-Key": k, "X-Goog-FieldMask": init.fields, ...(init.body ? { "content-type": "application/json" } : {}) },
    body: init.body ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`Places ${res.status}: ${(await res.text().catch(() => "")).slice(0, 160)}`);
  return (await res.json()) as T;
}

/** The client's own Google listing, found once by name and town and remembered in their SEO settings. */
async function placeIdFor(c: Client): Promise<string | null> {
  const s = await getSettings(c.id);
  const cfg = s?.config;
  if (cfg?.placeId) return cfg.placeId;
  const name = cfg?.facts?.businessName || clientLabel(c);
  const town = cfg?.towns?.[0] ?? "";
  const r = await places<{ places?: { id: string; displayName?: { text?: string } }[] }>("places:searchText", { method: "POST", body: { textQuery: `${name} ${town}`.trim(), pageSize: 1, regionCode: c.country === "US" ? "US" : "GB" }, fields: "places.id,places.displayName" });
  const p = r.places?.[0];
  if (!p) return null;
  // Only trust a match whose name shares a real word with the business name.
  const words = name.toLowerCase().split(/\W+/).filter((w) => w.length > 3);
  const found = (p.displayName?.text ?? "").toLowerCase();
  if (!words.some((w) => found.includes(w))) return null;
  await saveConfig(c.id, { placeId: p.id });
  return p.id;
}

/**
 * Checks the client's Google listing for reviews we haven't seen, saves them and pings the owner.
 * For clients whose Business Profile isn't connected through the Google API. The first run only records what's there.
 */
export async function watchReviews(c: Client): Promise<string> {
  if (c.gbp_reviews_path) return "skipped: profile connected";
  if (!key()) return "skipped: no key";
  const placeId = await placeIdFor(c);
  if (!placeId) return "no listing found";
  const p = await places<{ rating?: number; userRatingCount?: number; googleMapsUri?: string; reviews?: PlaceReview[] }>(`places/${encodeURIComponent(placeId)}?languageCode=en`, { fields: "rating,userRatingCount,googleMapsUri,reviews" });
  const { count: had } = await db().from("google_reviews").select("id", { count: "exact", head: true }).eq("client_id", c.id);
  const first = !had;
  let added = 0;
  for (const r of p.reviews ?? []) {
    const { data, error } = await db()
      .from("google_reviews")
      .upsert({ client_id: c.id, google_review_id: r.name, reviewer_name: r.authorAttribution?.displayName ?? null, rating: r.rating ?? null, comment: (r.originalText?.text ?? r.text?.text ?? "").slice(0, 4000) || null, created_at: r.publishTime ?? new Date().toISOString(), seen_at: first ? new Date().toISOString() : null }, { onConflict: "client_id,google_review_id", ignoreDuplicates: true })
      .select("id");
    if (error || !data?.length) continue;
    added++;
    if (!first) {
      const stars = "★".repeat(r.rating ?? 0);
      await notifyClient(c.id, { title: `New Google review ${stars}`, body: `${r.authorAttribution?.displayName ?? "A customer"}: ${(r.text?.text ?? "").slice(0, 140) || "No comment, just stars."}`, url: p.googleMapsUri ?? `/m/${c.dashboard_token}/reviews`, tag: r.name });
    }
  }
  await db().from("clients").update({ google_rating: p.rating ?? c.google_rating, google_review_count: p.userRatingCount ?? c.google_review_count }).eq("id", c.id);
  if (p.rating) await db().from("google_rating_history").upsert({ client_id: c.id, day: new Date().toISOString().slice(0, 10), rating: p.rating, review_count: p.userRatingCount ?? null });
  return first ? `recorded ${added} existing reviews` : `${added} new`;
}
