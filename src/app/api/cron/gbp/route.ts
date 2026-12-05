import { env, seoEnv } from "@/lib/env";
import { dataBlocked } from "@/lib/gbp/dataforseo";
import { dueForScan, scanClient } from "@/lib/gbp/scan";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Runs every hour on Mondays (see vercel.json). Scans each client whose last grid scan is 6 or more days old,
 * one at a time, until the time runs low; the next hour picks up the rest. Off unless SEO_AUTOPILOT=1 and DataForSEO is connected.
 */
export async function GET(request: Request) {
  if (request.headers.get("authorization") !== `Bearer ${env.cronSecret}`) return new Response("Unauthorized", { status: 401 });
  if (!seoEnv.on()) return Response.json({ ok: true, off: true });
  const blocked = await dataBlocked();
  if (blocked) return Response.json({ ok: true, skipped: blocked });

  const started = Date.now();
  const log: string[] = [];
  for (const id of await dueForScan()) {
    if (Date.now() - started > 200_000) break;
    try {
      const r = await scanClient(id);
      log.push(`${id}: ${r.note ?? r.outcomes.map((o) => `${o.keyword} ${o.error ? "failed" : `${Math.round(o.coverage * 100)}%`}`).join(", ")}`);
      if (r.note && (await dataBlocked())) break;
    } catch (err) {
      log.push(`${id}: ${err instanceof Error ? err.message : err}`);
    }
  }
  return Response.json({ ok: true, log });
}
