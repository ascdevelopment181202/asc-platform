"use server";

import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { dataBlocked } from "@/lib/gbp/dataforseo";
import { SIZES } from "@/lib/gbp/grid";
import { addKeywords, removeKeyword, scanClient, suggestKeywords } from "@/lib/gbp/scan";
import { clientGbp } from "@/lib/gbp/view";
import { ensureSettings, saveConfig } from "@/lib/seo/store";

// Every route under /admin is behind the Basic auth in src/proxy.ts, including these actions.

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

function back(f: FormData, msg: string): never {
  const url = new URL(str(f, "back") || "/admin/gbp", "http://x");
  url.searchParams.set("msg", msg.slice(0, 300));
  revalidatePath("/admin/gbp", "layout");
  redirect(`${url.pathname}${url.search}`);
}

export async function addKeywordsAction(f: FormData) {
  const clientId = str(f, "clientId");
  const words = str(f, "keywords").split(/[\n,;]+/);
  const n = await addKeywords(clientId, words);
  back(f, n ? `Tracking ${n} more keyword${n === 1 ? "" : "s"}. They're scanned on the next run, or press Scan now.` : "Nothing added: keywords need 3 to 80 characters.");
}

export async function removeKeywordAction(f: FormData) {
  await removeKeyword(str(f, "clientId"), str(f, "keyword"));
  back(f, `Stopped tracking "${str(f, "keyword")}". Past scans are kept.`);
}

export async function suggestKeywordsAction(f: FormData) {
  const clientId = str(f, "clientId");
  const s = await ensureSettings(clientId);
  const v = await clientGbp(clientId);
  const words = await suggestKeywords(clientId, s.config, v?.profile?.category);
  if (!words.length) back(f, "No suggestions yet: add the client's services and towns in SEO settings first.");
  const n = await addKeywords(clientId, words);
  back(f, `Added ${n} suggested keyword${n === 1 ? "" : "s"}. Remove any that don't fit.`);
}

export async function scanNowAction(f: FormData) {
  const clientId = str(f, "clientId");
  const blocked = await dataBlocked();
  if (blocked) back(f, blocked);
  const keyword = str(f, "keyword") || undefined;
  after(async () => {
    await scanClient(clientId, { onlyKeyword: keyword }).catch((err) => console.error("Grid scan failed", clientId, err));
  });
  back(f, keyword ? `Scanning "${keyword}" now. Refresh in a minute.` : "Scanning every keyword now. It takes a minute or two; refresh to see the grid.");
}

export async function saveGridAction(f: FormData) {
  const clientId = str(f, "clientId");
  const s = await ensureSettings(clientId);
  const size = Number(str(f, "size"));
  const radiusKm = Number(str(f, "radiusKm"));
  const lat = str(f, "lat") ? Number(str(f, "lat")) : undefined;
  const lng = str(f, "lng") ? Number(str(f, "lng")) : undefined;
  if (!SIZES.includes(size as (typeof SIZES)[number])) back(f, "Grid size must be 3, 5, 7 or 9.");
  if (!(radiusKm >= 0.5 && radiusKm <= 50)) back(f, "Radius must be between 0.5 and 50 km.");
  if ((lat !== undefined && !(lat >= -90 && lat <= 90)) || (lng !== undefined && !(lng >= -180 && lng <= 180))) back(f, "That latitude or longitude isn't valid.");
  await saveConfig(clientId, { grid: { ...s.config.grid, size, radiusKm, ...(lat !== undefined && lng !== undefined ? { lat, lng } : {}) } });
  back(f, `Grid saved: ${size}x${size} points, ${radiusKm} km from the centre. Each keyword costs about $${(size * size * 0.002).toFixed(2)} a scan.`);
}
