import { env } from "@/lib/env";
import { db, type Client } from "@/lib/supabase";
import { allSettings } from "@/lib/seo/store";
import { leadFlowConfig, sweepClient } from "@/lib/lead-flow";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Lead flow, hourly (see vercel.json). Re-tries lead checks that didn't finish, and at each client's sweep
 * hour (7am by default, their time) chases leads waiting on info and hands the rest to the office.
 * Every chase is claimed in client_messages first, so a second run never sends it twice.
 */
export async function GET(request: Request) {
  if (request.headers.get("authorization") !== `Bearer ${env.cronSecret}`) return new Response("Unauthorized", { status: 401 });
  const log: string[] = [];
  for (const s of await allSettings()) {
    const cfg = leadFlowConfig(s.config);
    if (!cfg.enabled) continue;
    const { data: c } = await db().from("clients").select("*").eq("id", s.client_id).maybeSingle<Client>();
    if (!c || c.status === "cancelled") continue;
    try {
      log.push(...(await sweepClient(c, cfg)));
    } catch (err) {
      log.push(`${c.id}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  return Response.json({ ok: true, log });
}
