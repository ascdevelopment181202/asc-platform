// Pure profile health score, from public Google Maps data. No server imports, so it is unit tested.

export type ProfileData = {
  name: string;
  cid?: string;
  placeId?: string;
  rating?: number | null;
  reviews?: number | null;
  photos?: number | null;
  category?: string | null;
  additionalCategories?: string[];
  description?: string | null;
  hasHours?: boolean;
  website?: string | null;
  phone?: string | null;
  claimed?: boolean | null;
  attributes?: number | null; // how many attributes are set
  lat?: number;
  lng?: number;
  address?: string | null;
};

export type HealthCheck = { key: string; label: string; weight: number; score: number; detail: string; fix?: string };
export type Health = { score: number; checks: HealthCheck[] };

const median = (xs: number[]) => {
  const s = xs.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (!s.length) return 0;
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

const lc = (s?: string | null) => (s ?? "").trim().toLowerCase();

/** Categories used by at least `min` competitors that the client doesn't have. */
export function missingCategories(client: ProfileData, competitors: ProfileData[], min = 2): string[] {
  const mine = new Set([client.category, ...(client.additionalCategories ?? [])].map(lc).filter(Boolean));
  const counts = new Map<string, { name: string; n: number }>();
  for (const c of competitors) {
    for (const cat of new Set([c.category, ...(c.additionalCategories ?? [])].filter(Boolean) as string[])) {
      const k = lc(cat);
      const e = counts.get(k) ?? { name: cat, n: 0 };
      e.n++;
      counts.set(k, e);
    }
  }
  return [...counts.entries()].filter(([k, e]) => e.n >= min && !mine.has(k)).sort((a, b) => b[1].n - a[1].n).map(([, e]) => e.name);
}

/** The primary category most competitors use, if any. */
export function commonPrimary(competitors: ProfileData[]): string | null {
  const counts = new Map<string, { name: string; n: number }>();
  for (const c of competitors) if (c.category) {
    const e = counts.get(lc(c.category)) ?? { name: c.category, n: 0 };
    e.n++;
    counts.set(lc(c.category), e);
  }
  const best = [...counts.values()].sort((a, b) => b.n - a.n)[0];
  return best && best.n >= 2 ? best.name : null;
}

/**
 * Scores the profile out of 100 against fixed basics and against the businesses beating it on the map.
 * `reviewsGained` / `competitorReviewsGained` are reviews gained over the last 30 days; leave them out until there's history.
 */
export function profileHealth(client: ProfileData, competitors: ProfileData[], momentum?: { reviewsGained: number; competitorReviewsGained: number[] }): Health {
  const checks: HealthCheck[] = [];
  const add = (c: HealthCheck) => checks.push({ ...c, score: Math.max(0, Math.min(1, c.score)) });
  const compReviews = median(competitors.map((c) => c.reviews ?? 0));
  const compPhotos = median(competitors.map((c) => c.photos ?? 0));

  add({ key: "claimed", label: "Profile is claimed", weight: 10, score: client.claimed === false ? 0 : 1, detail: client.claimed === false ? "Google shows this listing as unclaimed." : "Claimed.", fix: client.claimed === false ? "Claim the listing at business.google.com, then add ayush@ascdev.tech as an owner." : undefined });

  const primary = commonPrimary(competitors);
  const primaryOk = !primary || lc(primary) === lc(client.category);
  add({ key: "primary_category", label: "Primary category matches the market", weight: 12, score: primaryOk ? 1 : 0, detail: primaryOk ? `Primary category: ${client.category ?? "not shown"}.` : `Primary category is "${client.category ?? "none"}", but most businesses beating it use "${primary}".`, fix: primaryOk ? undefined : `If it fits the business, change the primary category to "${primary}". This is often the single biggest ranking lever.` });

  const missing = missingCategories(client, competitors);
  const extra = (client.additionalCategories ?? []).length;
  add({ key: "secondary_categories", label: "Secondary categories cover the services", weight: 8, score: missing.length ? 0.3 : extra >= 2 ? 1 : 0.6, detail: missing.length ? `Competitors also use: ${missing.slice(0, 4).join(", ")}.` : `${extra} secondary categor${extra === 1 ? "y" : "ies"}.`, fix: missing.length ? `Add the ones that match real services: ${missing.slice(0, 4).join(", ")}.` : extra < 2 ? "Add one or two secondary categories for other services offered." : undefined });

  const desc = client.description?.trim() ?? "";
  add({ key: "description", label: "Description is full and specific", weight: 10, score: desc.length >= 400 ? 1 : desc.length >= 200 ? 0.6 : desc.length ? 0.3 : 0, detail: desc.length ? `${desc.length} of 750 characters used.` : "No description is showing.", fix: desc.length >= 400 ? undefined : "Write a 600 to 750 character description naming the main services and towns. The SEO autopilot can draft one for this client." });

  const photos = client.photos ?? 0;
  const photoTarget = Math.max(20, Math.round(compPhotos));
  add({ key: "photos", label: "Enough photos", weight: 10, score: photos / photoTarget, detail: `${photos} photos. Target ${photoTarget}${compPhotos ? ` (competitors' median is ${Math.round(compPhotos)})` : ""}.`, fix: photos >= photoTarget ? undefined : `Add ${photoTarget - photos} real job photos, a few a week rather than all at once.` });

  const reviews = client.reviews ?? 0;
  const reviewTarget = Math.max(10, Math.round(compReviews));
  add({ key: "reviews", label: "Review count keeps up with competitors", weight: 15, score: reviews / reviewTarget, detail: `${reviews} reviews. Competitors beating it have a median of ${Math.round(compReviews)}.`, fix: reviews >= reviewTarget ? undefined : `${reviewTarget - reviews} more reviews to reach the competitors' median. Send review requests after every job.` });

  const rating = client.rating ?? 0;
  add({ key: "rating", label: "Rating is 4.5 or higher", weight: 10, score: rating >= 4.5 ? 1 : rating >= 4.2 ? 0.6 : rating >= 4 ? 0.3 : 0, detail: rating ? `${rating.toFixed(1)} stars.` : "No rating yet.", fix: rating >= 4.5 ? undefined : "Reply to every review and ask every happy customer. Never filter who gets asked." });

  if (momentum) {
    const target = Math.max(1, median(momentum.competitorReviewsGained));
    add({ key: "review_velocity", label: "Getting reviews as fast as competitors", weight: 10, score: momentum.reviewsGained / target, detail: `${momentum.reviewsGained} new reviews in 30 days. Competitors' median: ${Math.round(target)}.`, fix: momentum.reviewsGained >= target ? undefined : "Steady new reviews matter more than the total. Turn on review requests for every finished job." });
  }

  add({ key: "hours", label: "Opening hours set", weight: 5, score: client.hasHours ? 1 : 0, detail: client.hasHours ? "Hours are set." : "No opening hours showing.", fix: client.hasHours ? undefined : "Add opening hours. Profiles without them are shown less." });
  add({ key: "website", label: "Website linked", weight: 5, score: client.website ? 1 : 0, detail: client.website ? `Links to ${client.website}.` : "No website on the profile.", fix: client.website ? undefined : "Add the website link (with UTM tags so its visits are tracked)." });
  add({ key: "phone", label: "Phone number listed", weight: 5, score: client.phone ? 1 : 0, detail: client.phone ? `Phone ${client.phone}.` : "No phone number showing.", fix: client.phone ? undefined : "Add the business phone number." });

  const total = checks.reduce((n, c) => n + c.weight, 0);
  const got = checks.reduce((n, c) => n + c.weight * c.score, 0);
  return { score: Math.round((got / total) * 100), checks: checks.sort((a, b) => a.score - b.score || b.weight - a.weight) };
}

/** Reviews gained between two snapshots, never negative (Google sometimes removes reviews). */
export const gained = (now?: number | null, before?: number | null) => (now !== null && now !== undefined && before !== null && before !== undefined ? Math.max(0, now - before) : null);
