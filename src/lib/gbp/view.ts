import "server-only";
import { db } from "@/lib/supabase";
import { getSettings } from "@/lib/seo/store";
import type { SeoConfig } from "@/lib/seo/types";
import type { PointResult } from "./grid";
import { gained, profileHealth, type Health, type ProfileData } from "./health";
import { keywordsFor, type Keyword } from "./scan";

export type ScanRow = { keyword: string; scanned_on: string; size: number; radius_km: number; coverage: number; found: number; avg_rank: number | null; points: PointResult[] };
type Snap = { taken_on: string; cid: string; is_client: boolean; name: string; data: ProfileData };

export type Rival = ProfileData & { cid: string; reviewsGained: number | null; photosGained: number | null };

export type ClientGbp = {
  id: string;
  name: string;
  cfg: SeoConfig;
  keywords: Keyword[];
  latest: ScanRow[]; // newest scan per keyword
  history: Map<string, { scanned_on: string; coverage: number; avg_rank: number | null }[]>;
  profile: ProfileData | null;
  rivals: Rival[];
  reviewsGained: number | null;
  health: Health | null;
  snapshotOn: string | null;
};

const daysAgo = (d: string, n: number) => new Date(Date.parse(d) - n * 86_400_000).toISOString().slice(0, 10);

/** The snapshot of `cid` closest to 30 days before `on`, at least 21 days earlier. */
function monthBefore(snaps: Snap[], cid: string, on: string): Snap | undefined {
  const cutoff = daysAgo(on, 21);
  return snaps.filter((s) => s.cid === cid && s.taken_on <= cutoff).sort((a, b) => Math.abs(Date.parse(a.taken_on) - Date.parse(daysAgo(on, 30))) - Math.abs(Date.parse(b.taken_on) - Date.parse(daysAgo(on, 30))))[0];
}

export async function clientGbp(clientId: string): Promise<ClientGbp | null> {
  const [{ data: c }, settings, keywords] = await Promise.all([
    db().from("clients").select("id, business_name").eq("id", clientId).maybeSingle<{ id: string; business_name: string | null }>(),
    getSettings(clientId),
    keywordsFor(clientId),
  ]);
  if (!c) return null;
  const since = daysAgo(new Date().toISOString().slice(0, 10), 120);
  const [{ data: scans }, { data: snaps }] = await Promise.all([
    db().from("gbp_grid_scans").select("keyword, scanned_on, size, radius_km, coverage, found, avg_rank, points").eq("client_id", clientId).gte("scanned_on", since).order("scanned_on", { ascending: false }).returns<ScanRow[]>(),
    db().from("gbp_snapshots").select("taken_on, cid, is_client, name, data").eq("client_id", clientId).gte("taken_on", since).order("taken_on", { ascending: false }).returns<Snap[]>(),
  ]);

  const latest: ScanRow[] = [];
  const history = new Map<string, { scanned_on: string; coverage: number; avg_rank: number | null }[]>();
  for (const s of scans ?? []) {
    const row = { ...s, coverage: Number(s.coverage), found: Number(s.found), avg_rank: s.avg_rank === null ? null : Number(s.avg_rank) };
    if (!history.has(s.keyword)) latest.push(row);
    history.set(s.keyword, [...(history.get(s.keyword) ?? []), { scanned_on: s.scanned_on, coverage: row.coverage, avg_rank: row.avg_rank }]);
  }
  for (const [k, v] of history) history.set(k, v.reverse());

  const all = snaps ?? [];
  const snapshotOn = all.find((s) => s.is_client)?.taken_on ?? all[0]?.taken_on ?? null;
  const today = snapshotOn ? all.filter((s) => s.taken_on === snapshotOn) : [];
  const mine = today.find((s) => s.is_client);
  const rivals: Rival[] = today.filter((s) => !s.is_client).map((s) => {
    const before = monthBefore(all, s.cid, s.taken_on);
    return { ...s.data, cid: s.cid, reviewsGained: gained(s.data.reviews, before?.data.reviews), photosGained: gained(s.data.photos, before?.data.photos) };
  });
  const mineBefore = mine ? monthBefore(all, mine.cid, mine.taken_on) : undefined;
  const reviewsGained = mine ? gained(mine.data.reviews, mineBefore?.data.reviews) : null;
  const rivalGains = rivals.map((r) => r.reviewsGained).filter((n): n is number => n !== null);
  const health = mine ? profileHealth(mine.data, rivals, reviewsGained !== null && rivalGains.length ? { reviewsGained, competitorReviewsGained: rivalGains } : undefined) : null;

  return { id: c.id, name: c.business_name ?? "Client", cfg: settings?.config ?? {}, keywords, latest, history, profile: mine?.data ?? null, rivals, reviewsGained, health, snapshotOn };
}

export type OverviewRow = { id: string; name: string; keywords: number; coverage: number | null; avgRank: number | null; lastScan: string | null; rating: number | null; reviews: number | null; reviewsGained: number | null; health: number | null; worst: string | null };

/** One row per client set up in SEO, worst health first. */
export async function overview(): Promise<OverviewRow[]> {
  const { data: settings } = await db().from("seo_settings").select("client_id").returns<{ client_id: string }[]>();
  const rows = await Promise.all((settings ?? []).map(async ({ client_id }): Promise<OverviewRow | null> => {
    const v = await clientGbp(client_id);
    if (!v) return null;
    const cov = v.latest.length ? v.latest.reduce((n, s) => n + s.coverage, 0) / v.latest.length : null;
    const ranks = v.latest.map((s) => s.avg_rank).filter((r): r is number => r !== null);
    return {
      id: v.id,
      name: v.name,
      keywords: v.keywords.filter((k) => k.active).length,
      coverage: cov,
      avgRank: ranks.length ? Math.round((ranks.reduce((a, b) => a + b, 0) / ranks.length) * 10) / 10 : null,
      lastScan: v.latest[0]?.scanned_on ?? null,
      rating: v.profile?.rating ?? null,
      reviews: v.profile?.reviews ?? null,
      reviewsGained: v.reviewsGained,
      health: v.health?.score ?? null,
      worst: v.health?.checks.find((c) => c.fix)?.fix ?? null,
    };
  }));
  return rows.filter((r): r is OverviewRow => !!r).sort((a, b) => (a.health ?? 101) - (b.health ?? 101) || a.name.localeCompare(b.name));
}
