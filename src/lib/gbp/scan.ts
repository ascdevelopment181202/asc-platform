import "server-only";
import { db } from "@/lib/supabase";
import { claudeJson, MODELS } from "@/lib/seo/ai";
import { getSettings, kvGet, kvSet, saveConfig, todayLondon } from "@/lib/seo/store";
import type { GridConfig, SeoConfig } from "@/lib/seo/types";
import { businessInfo, dataBlocked, findBusiness, mapsSearch } from "./dataforseo";
import { gbpSiteFindings } from "./findings";
import { gridPoints, isClientListing, summariseGrid, tallyCompetitors, zoomFor, type PointResult } from "./grid";
import type { ProfileData } from "./health";

export const DEFAULT_SIZE = 5;
export const DEFAULT_RADIUS_KM = 8;
const CONCURRENCY = 6;

export type Keyword = { keyword: string; active: boolean };

export async function keywordsFor(clientId: string): Promise<Keyword[]> {
  const { data } = await db().from("gbp_keywords").select("keyword, active").eq("client_id", clientId).order("created_at").returns<Keyword[]>();
  return data ?? [];
}

export async function addKeywords(clientId: string, words: string[]) {
  const rows = words.map((w) => w.trim().toLowerCase()).filter((w) => w.length >= 3 && w.length <= 80).map((keyword) => ({ client_id: clientId, keyword, active: true }));
  if (rows.length) await db().from("gbp_keywords").upsert(rows, { onConflict: "client_id,keyword", ignoreDuplicates: true });
  return rows.length;
}

export const removeKeyword = (clientId: string, keyword: string) => db().from("gbp_keywords").delete().eq("client_id", clientId).eq("keyword", keyword);

/** Searches a customer would type, from the client's services and towns. Claude picks them when connected. */
export async function suggestKeywords(clientId: string, cfg: SeoConfig, category?: string | null): Promise<string[]> {
  const services = cfg.services ?? [];
  const towns = cfg.towns ?? [];
  const fallback = services.slice(0, 4).flatMap((s) => [`${s} ${towns[0] ?? ""}`.trim(), s]).concat(services[0] && towns[1] ? [`${services[0]} ${towns[1]}`] : []);
  try {
    const r = await claudeJson<{ keywords: string[] }>({
      clientId,
      purpose: "gbp-keywords",
      model: MODELS.quick,
      system: "You pick the Google Maps searches a local service business should track. Return 10 to 15 short searches real customers type: the main service alone (Maps adds the area), service plus main town, close variants and the 2 or 3 most valuable other services. Lowercase. No brand names, no 'near me', no duplicates.",
      user: JSON.stringify({ trade: cfg.trade, primaryCategory: category, services, towns, country: cfg.country ?? "GB" }) + '\nJSON shape: {"keywords": ["..."]}',
      maxTokens: 800,
    });
    const k = (r?.keywords ?? []).map((x) => x.trim().toLowerCase()).filter(Boolean);
    if (k.length) return [...new Set(k)].slice(0, 15);
  } catch {}
  return [...new Set(fallback.map((x) => x.toLowerCase()))].filter(Boolean).slice(0, 10);
}

/** Fills in the grid centre and the client's Google id, looking the business up once if needed. */
export async function resolveGrid(clientId: string, cfg: SeoConfig): Promise<{ grid: Required<Pick<GridConfig, "size" | "radiusKm" | "lat" | "lng">> & GridConfig; note?: string }> {
  const g: GridConfig = { size: DEFAULT_SIZE, radiusKm: DEFAULT_RADIUS_KM, ...cfg.grid };
  if (g.lat === undefined || g.lng === undefined) {
    if (cfg.lat !== undefined && cfg.lng !== undefined) {
      g.lat = cfg.lat;
      g.lng = cfg.lng;
    } else if (cfg.facts?.businessName) {
      const found = await findBusiness(cfg.facts.businessName, cfg.towns?.[0] ?? "", cfg.country ?? "GB");
      if (found?.lat !== undefined && found.lng !== undefined) Object.assign(g, { lat: found.lat, lng: found.lng, cid: g.cid ?? found.cid, placeId: g.placeId ?? found.placeId });
    }
  }
  if (g.lat === undefined || g.lng === undefined) throw new Error("No location for this client yet. Set the grid centre (latitude and longitude) in the Settings section below.");
  await saveConfig(clientId, { grid: g });
  return { grid: g as Required<Pick<GridConfig, "size" | "radiusKm" | "lat" | "lng">> & GridConfig };
}

async function pool<T, R>(items: T[], n: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) {
      const k = i++;
      out[k] = await fn(items[k]);
    }
  }));
  return out;
}

export type ScanOutcome = { keyword: string; coverage: number; avgRank: number | null; error?: string };

/** What the last scan did, shown on the client page so a failure is never silent. */
export type ScanStatus = { at: string; state: "running" | "ok" | "failed"; message?: string };
const statusKey = (clientId: string) => `gbp:status:${clientId}`;
export const scanStatus = (clientId: string) => kvGet<ScanStatus>(statusKey(clientId));
const setStatus = (clientId: string, state: ScanStatus["state"], message?: string) => kvSet(statusKey(clientId), { at: new Date().toISOString(), state, message } satisfies ScanStatus);

/** Scans every active keyword across the grid, then snapshots the client and the competitors beating it. */
export async function scanClient(clientId: string, opts: { onlyKeyword?: string } = {}): Promise<{ outcomes: ScanOutcome[]; note?: string }> {
  await setStatus(clientId, "running");
  try {
    const r = await runScan(clientId, opts);
    // Website fixes the profile points to go into the SEO inbox. Never let this fail the scan.
    if (!opts.onlyKeyword && !r.note) await gbpSiteFindings(clientId).catch((err) => console.error("Google Profile site findings failed", clientId, err));
    const failed = r.outcomes.filter((o) => o.error);
    if (r.note) await setStatus(clientId, "failed", r.note);
    else if (failed.length) await setStatus(clientId, failed.length === r.outcomes.length ? "failed" : "ok", `${failed.length} of ${r.outcomes.length} keywords failed: ${failed[0].error}`);
    else await setStatus(clientId, "ok", `Scanned ${r.outcomes.length} keyword${r.outcomes.length === 1 ? "" : "s"}.`);
    return r;
  } catch (err) {
    await setStatus(clientId, "failed", err instanceof Error ? err.message : String(err));
    throw err;
  }
}

async function runScan(clientId: string, opts: { onlyKeyword?: string }): Promise<{ outcomes: ScanOutcome[]; note?: string }> {
  const blocked = await dataBlocked();
  if (blocked) return { outcomes: [], note: blocked };
  const s = await getSettings(clientId);
  if (!s) return { outcomes: [], note: "Set this client up in SEO first (services, towns and location)." };
  const cfg = s.config;
  const { grid } = await resolveGrid(clientId, cfg);
  const words = (await keywordsFor(clientId)).filter((k) => k.active && (!opts.onlyKeyword || k.keyword === opts.onlyKeyword));
  if (!words.length) return { outcomes: [], note: "Add at least one keyword to track." };

  const country = cfg.country ?? "GB";
  const points = gridPoints({ lat: grid.lat, lng: grid.lng }, grid.size, grid.radiusKm);
  const zoom = zoomFor(grid.radiusKm, grid.size);
  const today = todayLondon();
  const client = { cid: grid.cid, placeId: grid.placeId, domain: cfg.domain, name: cfg.facts?.businessName };
  const outcomes: ScanOutcome[] = [];
  const seen = new Map<string, ProfileData>(); // every listing seen, for snapshots
  let clientProfile: ProfileData | null = null;
  const allPoints: PointResult[] = [];

  for (const { keyword } of words) {
    const stop = await dataBlocked();
    if (stop) {
      outcomes.push({ keyword, coverage: 0, avgRank: null, error: stop });
      break;
    }
    let cost = 0;
    try {
      const results = await pool(points, CONCURRENCY, async (p) => {
        const r = await mapsSearch(keyword, p, zoom, { country });
        cost += r.cost;
        const idx = r.listings.findIndex((l) => isClientListing(l, client));
        if (idx >= 0) {
          const me = r.listings[idx];
          clientProfile ??= me.profile;
          if (!client.cid && me.cid) client.cid = me.cid;
        }
        for (const l of r.listings.slice(0, 10)) if (l.cid && !seen.has(l.cid)) seen.set(l.cid, l.profile);
        return { ...p, rank: idx >= 0 ? idx + 1 : null, top: r.listings.slice(0, 10).map(({ name, cid, placeId, domain }) => ({ name, cid, placeId, domain })) } satisfies PointResult;
      });
      allPoints.push(...results);
      const sum = summariseGrid(results);
      await db().from("gbp_grid_scans").upsert({ client_id: clientId, keyword, scanned_on: today, size: grid.size, radius_km: grid.radiusKm, center_lat: grid.lat, center_lng: grid.lng, coverage: sum.coverage, found: sum.found, avg_rank: sum.avgRank, points: results, cost_usd: cost }, { onConflict: "client_id,keyword,scanned_on" });
      outcomes.push({ keyword, coverage: sum.coverage, avgRank: sum.avgRank });
    } catch (err) {
      outcomes.push({ keyword, coverage: 0, avgRank: null, error: err instanceof Error ? err.message : String(err) });
    }
  }

  if (client.cid && client.cid !== grid.cid) await saveConfig(clientId, { grid: { ...grid, cid: client.cid } });

  // Snapshots: the client plus the five businesses that beat it most often, with full details.
  if (!opts.onlyKeyword) {
    const rivals = tallyCompetitors(allPoints, client, 5);
    const targets: { cid: string; isClient: boolean; base?: ProfileData }[] = [];
    if (client.cid) targets.push({ cid: client.cid, isClient: true, base: clientProfile ?? undefined });
    for (const r of rivals) if (r.cid) targets.push({ cid: r.cid, isClient: false, base: seen.get(r.cid) });
    await pool(targets, 3, async (t) => {
      const full = await businessInfo(t.cid, country).catch(() => null);
      const data = { ...t.base, ...stripEmpty(full ?? {}) } as ProfileData;
      if (!data.name) return;
      await db().from("gbp_snapshots").upsert({ client_id: clientId, taken_on: today, cid: t.cid, is_client: t.isClient, name: data.name, data }, { onConflict: "client_id,taken_on,cid" });
    });
  }
  return { outcomes };
}

const stripEmpty = (o: object) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null && v !== undefined && v !== ""));

/** Clients with keywords whose last full scan is a week old or more, oldest first. */
export async function dueForScan(limit = 50): Promise<string[]> {
  const { data: kw } = await db().from("gbp_keywords").select("client_id").eq("active", true).returns<{ client_id: string }[]>();
  const ids = [...new Set((kw ?? []).map((k) => k.client_id))];
  if (!ids.length) return [];
  const { data: scans } = await db().from("gbp_grid_scans").select("client_id, scanned_on").in("client_id", ids).order("scanned_on", { ascending: false }).returns<{ client_id: string; scanned_on: string }[]>();
  const last = new Map<string, string>();
  for (const s of scans ?? []) if (!last.has(s.client_id)) last.set(s.client_id, s.scanned_on);
  const cutoff = new Date(Date.now() - 6 * 86_400_000).toISOString().slice(0, 10);
  return ids.filter((id) => (last.get(id) ?? "") < cutoff).sort((a, b) => (last.get(a) ?? "").localeCompare(last.get(b) ?? "")).slice(0, limit);
}
