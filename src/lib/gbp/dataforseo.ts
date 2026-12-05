import "server-only";
import { seoEnv } from "@/lib/env";
import { kvGet, kvSet, todayLondon } from "@/lib/seo/store";
import type { LatLng, Listing } from "./grid";
import type { ProfileData } from "./health";

/**
 * DataForSEO: public Google Maps results seen from any point, and public profile details.
 * This is what the grid and competitor tracking run on. It needs no Google API approval.
 * Docs: https://docs.dataforseo.com/v3/serp/google/maps/live/advanced/ and /v3/business_data/google/my_business_info/live/
 */

const BASE = "https://api.dataforseo.com/v3";

export class DataUnavailable extends Error {}

/** Hard stop on DataForSEO spend across every client, in dollars a month. */
export const monthlyCapUsd = () => Number(process.env.GBP_DATA_MONTHLY_CAP_USD) || 25;
const spendKey = () => `gbp:data:${todayLondon().slice(0, 7)}`;
export const dataSpend = async () => (await kvGet<number>(spendKey())) ?? 0;

async function addSpend(usd: number) {
  if (!usd) return;
  await kvSet(spendKey(), Math.round(((await dataSpend()) + usd) * 100000) / 100000);
}

export async function dataBlocked(): Promise<string | null> {
  if (!seoEnv.dataForSeo()) return "Add DATAFORSEO_LOGIN and DATAFORSEO_PASSWORD in Vercel to turn on the rank grid and competitor tracking.";
  if ((await dataSpend()) >= monthlyCapUsd()) return `This month's DataForSEO cap of $${monthlyCapUsd()} has been reached. Scans restart next month, or raise GBP_DATA_MONTHLY_CAP_USD.`;
  return null;
}

type Task<T> = { status_code: number; status_message: string; cost?: number; result?: T[] | null };

async function post<T>(path: string, body: unknown): Promise<{ result: T | null; cost: number }> {
  const auth = seoEnv.dataForSeo();
  if (!auth) throw new DataUnavailable("DataForSEO isn't connected.");
  const res = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers: { authorization: `Basic ${Buffer.from(`${auth.login}:${auth.password}`).toString("base64")}`, "content-type": "application/json" },
    body: JSON.stringify([body]),
    signal: AbortSignal.timeout(60_000),
  });
  const json = (await res.json().catch(() => ({}))) as { status_code?: number; status_message?: string; tasks?: Task<T>[] };
  if (!res.ok || (json.status_code && json.status_code >= 40000)) throw new Error(`DataForSEO ${json.status_code ?? res.status}: ${json.status_message ?? "request failed"}`);
  const task = json.tasks?.[0];
  const cost = Number(task?.cost ?? 0);
  await addSpend(cost);
  // 40102 = "No Search Results": a valid answer, just empty.
  if (task && task.status_code >= 40000 && task.status_code !== 40102) throw new Error(`DataForSEO ${task.status_code}: ${task.status_message}`);
  return { result: task?.result?.[0] ?? null, cost };
}

type RawPlace = {
  type?: string;
  rank_absolute?: number;
  rank_group?: number;
  title?: string;
  cid?: string;
  place_id?: string;
  domain?: string;
  url?: string;
  phone?: string;
  address?: string;
  description?: string;
  category?: string;
  additional_categories?: string[] | null;
  rating?: { value?: number; votes_count?: number } | null;
  total_photos?: number;
  is_claimed?: boolean;
  latitude?: number;
  longitude?: number;
  work_hours?: { timetable?: Record<string, unknown> | null } | null;
  work_time?: { work_hours?: { timetable?: Record<string, unknown> | null } | null } | null;
  attributes?: { available_attributes?: Record<string, string[]> | null } | null;
};

export const toProfile = (p: RawPlace): ProfileData => ({
  name: p.title ?? "",
  cid: p.cid,
  placeId: p.place_id,
  rating: p.rating?.value ?? null,
  reviews: p.rating?.votes_count ?? null,
  photos: p.total_photos ?? null,
  category: p.category ?? null,
  additionalCategories: p.additional_categories ?? [],
  description: p.description ?? null,
  hasHours: !!(p.work_time?.work_hours?.timetable ?? p.work_hours?.timetable),
  website: p.url ?? null,
  phone: p.phone ?? null,
  claimed: p.is_claimed ?? null,
  attributes: p.attributes?.available_attributes ? Object.values(p.attributes.available_attributes).flat().length : null,
  lat: p.latitude,
  lng: p.longitude,
  address: p.address ?? null,
});

export type MapsResult = { listings: (Listing & { profile: ProfileData })[]; cost: number };

/** The Google Maps results a phone at `point` sees for `keyword`, top `depth`. */
export async function mapsSearch(keyword: string, point: LatLng, zoom: number, opts: { country?: "GB" | "US"; depth?: number } = {}): Promise<MapsResult> {
  const { result, cost } = await post<{ items?: RawPlace[] | null }>("/serp/google/maps/live/advanced", {
    keyword,
    location_coordinate: `${point.lat},${point.lng},${zoom}z`,
    language_code: "en",
    device: "mobile",
    os: opts.country === "US" ? "ios" : "android",
    depth: opts.depth ?? 20,
  });
  const items = (result?.items ?? []).filter((i) => i.type === "maps_search" || i.type === undefined).sort((a, b) => (a.rank_group ?? a.rank_absolute ?? 99) - (b.rank_group ?? b.rank_absolute ?? 99));
  return { listings: items.map((i) => ({ name: i.title ?? "", cid: i.cid, placeId: i.place_id, domain: i.domain, profile: toProfile(i) })), cost };
}

/** Full public details for one listing: description, hours, attributes and so on. */
export async function businessInfo(cid: string, country: "GB" | "US" = "GB"): Promise<ProfileData | null> {
  const { result } = await post<{ items?: RawPlace[] | null }>("/business_data/google/my_business_info/live", {
    keyword: `cid:${cid}`,
    location_code: country === "US" ? 2840 : 2826,
    language_code: "en",
  });
  const item = result?.items?.[0];
  return item ? toProfile(item) : null;
}

/** Finds a business by name and town, for clients set up before the grid existed. */
export async function findBusiness(name: string, near: string, country: "GB" | "US" = "GB"): Promise<ProfileData | null> {
  const { result } = await post<{ items?: RawPlace[] | null }>("/business_data/google/my_business_info/live", {
    keyword: `${name} ${near}`.trim(),
    location_code: country === "US" ? 2840 : 2826,
    language_code: "en",
  });
  const item = result?.items?.[0];
  return item ? toProfile(item) : null;
}
