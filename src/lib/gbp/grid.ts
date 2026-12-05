// Pure geometry and scoring for the Maps rank grid. No server imports, so it is unit tested.

export type LatLng = { lat: number; lng: number };
export type GridPoint = LatLng & { row: number; col: number };
export type Listing = { name: string; cid?: string; placeId?: string; domain?: string };
export type PointResult = GridPoint & { rank: number | null; top: Listing[] };

/** How deep we look at each point. Anything below this counts as "not found". */
export const DEPTH = 20;
export const SIZES = [3, 5, 7, 9] as const;

const KM_PER_DEG_LAT = 110.574;
const kmPerDegLng = (lat: number) => 111.32 * Math.cos((lat * Math.PI) / 180);

/** A square grid of points centred on the business, `size` points a side, edges `radiusKm` from the centre. Row 0 is north. */
export function gridPoints(center: LatLng, size: number, radiusKm: number): GridPoint[] {
  const n = Math.max(1, Math.round(size));
  const step = n === 1 ? 0 : (2 * radiusKm) / (n - 1);
  const half = (n - 1) / 2;
  const out: GridPoint[] = [];
  for (let row = 0; row < n; row++) {
    for (let col = 0; col < n; col++) {
      const north = (half - row) * step;
      const east = (col - half) * step;
      out.push({ row, col, lat: round6(center.lat + north / KM_PER_DEG_LAT), lng: round6(center.lng + east / kmPerDegLng(center.lat)) });
    }
  }
  return out;
}

const round6 = (n: number) => Math.round(n * 1e6) / 1e6;

/** Google Maps zoom that roughly shows the area around one grid point. Tighter grids look closer in. */
export function zoomFor(radiusKm: number, size: number): number {
  const spacing = size > 1 ? (2 * radiusKm) / (size - 1) : radiusKm;
  if (spacing <= 0.6) return 16;
  if (spacing <= 1.2) return 15;
  if (spacing <= 2.5) return 14;
  if (spacing <= 5) return 13;
  return 12;
}

const norm = (s: string) => s.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "");

/** Is this listing the client? By Google id first, then website, then name. */
export function isClientListing(l: Listing, client: { cid?: string; placeId?: string; domain?: string; name?: string }): boolean {
  if (client.cid && l.cid) return client.cid === l.cid;
  if (client.placeId && l.placeId) return client.placeId === l.placeId;
  const d = (s?: string) => (s ?? "").toLowerCase().replace(/^www\./, "");
  if (client.domain && l.domain && d(client.domain) === d(l.domain)) return true;
  const a = norm(client.name ?? "");
  const b = norm(l.name);
  return a.length >= 4 && b.length >= 4 && (a === b || a.includes(b) || b.includes(a));
}

export type GridSummary = { coverage: number; found: number; avgRank: number | null; points: number };

/** Coverage = share of points in the top 3 (the map pack). Found = share of points in the top DEPTH. */
export function summariseGrid(points: { rank: number | null }[]): GridSummary {
  const n = points.length;
  if (!n) return { coverage: 0, found: 0, avgRank: null, points: 0 };
  const ranks = points.map((p) => p.rank).filter((r): r is number => r !== null && r <= DEPTH);
  const top3 = ranks.filter((r) => r <= 3).length;
  return {
    coverage: top3 / n,
    found: ranks.length / n,
    avgRank: ranks.length ? Math.round((ranks.reduce((a, b) => a + b, 0) / ranks.length) * 10) / 10 : null,
    points: n,
  };
}

export type RankBand = "top3" | "good" | "weak" | "none";
export function band(rank: number | null): RankBand {
  if (rank === null || rank > DEPTH) return "none";
  if (rank <= 3) return "top3";
  if (rank <= 10) return "good";
  return "weak";
}

export type CompetitorTally = Listing & { top3: number; appearances: number; avgRank: number; share: number };

/** The businesses that beat the client most often across the grid, best first. */
export function tallyCompetitors(points: PointResult[], client: Parameters<typeof isClientListing>[1], limit = 5): CompetitorTally[] {
  const map = new Map<string, { l: Listing; top3: number; ranks: number[] }>();
  for (const p of points) {
    p.top.forEach((l, i) => {
      if (isClientListing(l, client)) return;
      const key = l.cid ?? l.placeId ?? norm(l.name);
      const e = map.get(key) ?? { l, top3: 0, ranks: [] };
      e.ranks.push(i + 1);
      if (i < 3) e.top3++;
      map.set(key, e);
    });
  }
  const n = Math.max(points.length, 1);
  return [...map.values()]
    .map(({ l, top3, ranks }) => ({ ...l, top3, appearances: ranks.length, avgRank: Math.round((ranks.reduce((a, b) => a + b, 0) / ranks.length) * 10) / 10, share: top3 / n }))
    .sort((a, b) => b.top3 - a.top3 || a.avgRank - b.avgRank)
    .slice(0, limit);
}

/** "+12 pts" style change between two coverage shares. */
export function coverageChange(now: number, before: number | null | undefined): number | null {
  if (before === null || before === undefined) return null;
  return Math.round((now - before) * 100);
}
