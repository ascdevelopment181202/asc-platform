import "server-only";
import { randomBytes } from "crypto";
import { db } from "@/lib/supabase";
import { seoEnv } from "@/lib/env";
import { sitemapPaths, type BlockKind } from "@/lib/site-cms-pure";

/** Per-client website settings for the copy editor. */
export type BuildSettings = { buildCommand: string | null; outputDirectory: string | null; installCommand: string | null; framework: string | null };
/** build: the project settings every rebuild must send. Vercel does not reliably carry them over, and a rebuild without them deploys an empty site. */
export type SiteSettings = { base: string; vercelProject: string; vercelTeam?: string; key: string; build?: BuildSettings };
export type EditRow = { id: string; path: string; kind: BlockKind; find: string; replace: string; live: string | null; status: "draft" | "published"; updated_at: string; published_at: string | null };
export type PublishRow = { id: string; requested_at: string; deployment_id: string | null; status: string; message: string | null };

export async function siteSettings(clientId: string): Promise<SiteSettings | null> {
  const { data } = await db().from("client_integrations").select("site").eq("client_id", clientId).maybeSingle<{ site: SiteSettings | null }>();
  return data?.site ?? null;
}

/** Admin setup: links a client to their site and Vercel project. Keeps the existing build key. */
export async function setupSite(clientId: string, base: string, vercelProject: string, vercelTeam?: string) {
  const old = await siteSettings(clientId);
  const site: SiteSettings = { base: base.replace(/\/$/, ""), vercelProject, vercelTeam, key: old?.key ?? randomBytes(18).toString("hex") };
  const { data } = await db().from("client_integrations").select("client_id").eq("client_id", clientId).maybeSingle();
  if (data) await db().from("client_integrations").update({ site, updated_at: new Date().toISOString() }).eq("client_id", clientId);
  else await db().from("client_integrations").insert({ client_id: clientId, site, updated_at: new Date().toISOString() });
  return site;
}

export async function clientIdForSiteKey(key: string) {
  if (!/^[0-9a-f]{36}$/.test(key)) return null;
  const { data } = await db().from("client_integrations").select("client_id").eq("site->>key", key).maybeSingle<{ client_id: string }>();
  return data?.client_id ?? null;
}

export async function edits(clientId: string, path?: string) {
  let q = db().from("site_copy_edits").select("*").eq("client_id", clientId);
  if (path) q = q.eq("path", path);
  const { data } = await q.order("updated_at", { ascending: false });
  return (data ?? []) as EditRow[];
}

/** What the site build applies: every published change that differs from the original. */
export async function liveEdits(clientId: string) {
  const { data } = await db().from("site_copy_edits").select("path,kind,find,live").eq("client_id", clientId).not("live", "is", null);
  return ((data ?? []) as { path: string; kind: BlockKind; find: string; live: string }[]).filter((e) => e.live !== e.find).map((e) => ({ path: e.path, kind: e.kind, find: e.find, replace: e.live }));
}

export async function saveEdit(clientId: string, path: string, kind: BlockKind, find: string, replace: string) {
  await db().from("site_copy_edits").upsert({ client_id: clientId, path, kind, find, replace, status: "draft", updated_at: new Date().toISOString() }, { onConflict: "client_id,path,kind,find" });
}

/** Rows whose latest wording isn't live yet. */
export const pending = (rows: EditRow[]) => rows.filter((r) => r.replace !== (r.live ?? r.find));

export async function lastPublish(clientId: string) {
  const { data } = await db().from("site_publishes").select("*").eq("client_id", clientId).order("requested_at", { ascending: false }).limit(1).maybeSingle<PublishRow>();
  return data;
}

const vercel = async <T>(s: SiteSettings, path: string, init?: { method?: string; body?: unknown }): Promise<T> => {
  const token = seoEnv.vercelToken();
  if (!token) throw new Error("Publishing isn't switched on yet. Ask ASC Development to finish setup.");
  const team = s.vercelTeam ?? process.env.VERCEL_TEAM_ID;
  const sep = path.includes("?") ? "&" : "?";
  const r = await fetch(`https://api.vercel.com${path}${team ? `${sep}teamId=${team}` : ""}`, { method: init?.method ?? "GET", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: init?.body ? JSON.stringify(init.body) : undefined, cache: "no-store", signal: AbortSignal.timeout(20_000) });
  const j = (await r.json().catch(() => null)) as (T & { error?: { message?: string } }) | null;
  if (!r.ok || !j) throw new Error(j?.error?.message || `Vercel said ${r.status}`);
  return j;
};

/**
 * Marks every draft as live and rebuilds the site from its current production deployment.
 * The build reads the live edits from /api/site-copy/<key>; if the build fails the old site stays up.
 */
export async function publish(clientId: string) {
  const s = await siteSettings(clientId);
  if (!s) throw new Error("This website isn't connected to the editor yet.");
  const rows = await edits(clientId);
  const now = new Date().toISOString();
  const todo = pending(rows);
  const { data: pub } = await db().from("site_publishes").insert({ client_id: clientId, status: "requested", message: `${todo.length} change${todo.length === 1 ? "" : "s"}` }).select("id").single<{ id: string }>();
  // Snapshot live wording first so a failed request can be retried with nothing lost.
  const before = todo.map((r) => ({ id: r.id, live: r.live, status: r.status }));
  for (const r of todo) await db().from("site_copy_edits").update({ live: r.replace, status: "published", published_at: now }).eq("id", r.id);
  try {
    const list = await vercel<{ deployments: { uid: string }[] }>(s, `/v6/deployments?projectId=${s.vercelProject}&target=production&state=READY&limit=1`);
    const last = list.deployments[0]?.uid;
    if (!last) throw new Error("No live version of the site found to rebuild.");
    if (!s.build?.buildCommand) throw new Error("Publishing isn't fully set up for this site yet. ASC Development has been told.");
    const d = await vercel<{ id: string }>(s, `/v13/deployments?forceNew=1&skipAutoDetectionConfirmation=1`, { method: "POST", body: { name: s.vercelProject, project: s.vercelProject, deploymentId: last, target: "production", projectSettings: s.build } });
    await db().from("site_publishes").update({ deployment_id: d.id, status: "building" }).eq("id", pub!.id);
    return { changes: todo.length };
  } catch (e) {
    for (const b of before) await db().from("site_copy_edits").update({ live: b.live, status: b.status }).eq("id", b.id);
    await db().from("site_publishes").update({ status: "failed", message: (e as Error).message }).eq("id", pub!.id);
    throw e;
  }
}

/** Refreshes the status of the latest publish from Vercel. */
export async function publishStatus(clientId: string) {
  const p = await lastPublish(clientId);
  if (!p || p.status !== "building" || !p.deployment_id) return p;
  const s = await siteSettings(clientId);
  if (!s) return p;
  try {
    const d = await vercel<{ readyState: string }>(s, `/v13/deployments/${p.deployment_id}`);
    let status = d.readyState === "READY" ? "live" : d.readyState === "ERROR" || d.readyState === "CANCELED" ? "failed" : "building";
    if (status === "live" && !(await siteHealthy(s.base))) status = "broken";
    if (status !== p.status) {
      await db().from("site_publishes").update({ status, message: status === "broken" ? "The site didn't come back properly after publishing. ASC Development needs to restore it." : status === "failed" ? "The site didn't build, so the previous version is still live. ASC Development has been told." : p.message }).eq("id", p.id);
      return { ...p, status };
    }
  } catch { /* leave as building */ }
  return p;
}

/** After a publish goes live: the home page must load and contain the page body. */
async function siteHealthy(base: string) {
  try {
    const r = await fetch(`${base}/?cb=${Date.now()}`, { cache: "no-store", signal: AbortSignal.timeout(15_000) });
    return r.ok && (await r.text()).includes("</main>");
  } catch {
    return false;
  }
}

export async function sitePages(base: string) {
  const r = await fetch(`${base}/sitemap.xml`, { cache: "no-store", signal: AbortSignal.timeout(15_000) });
  if (!r.ok) throw new Error(`Couldn't read the site's page list (${r.status}).`);
  return sitemapPaths(await r.text(), base);
}

export async function sitePage(base: string, path: string) {
  const r = await fetch(`${base}${path}`, { cache: "no-store", signal: AbortSignal.timeout(15_000) });
  if (!r.ok) throw new Error(`Couldn't load ${path} (${r.status}).`);
  return r.text();
}
