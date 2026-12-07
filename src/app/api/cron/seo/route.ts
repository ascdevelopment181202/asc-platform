import { env, seoEnv } from "@/lib/env";
import { db } from "@/lib/supabase";
import { progressPr } from "@/lib/seo/apply";
import { prune, runClient } from "@/lib/seo/engine";
import { morningEmail } from "@/lib/seo/mail";
import { allSettings, globalPaused, kvGet, kvSet, listActions, londonHour, todayLondon } from "@/lib/seo/store";
import { autoLink } from "@/lib/seo/autolink";
import { publishNextPost } from "@/lib/blog";
import { dueNow } from "@/lib/blog-html";
import { once } from "@/lib/clients";
import { zonedParts } from "@/lib/crm";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Runs hourly (see vercel.json) and does nothing unless SEO_AUTOPILOT=1.
 * From 5am UK time it works through each enabled client once a day, a few at a time,
 * carrying any it didn't reach into the next hour. A client that has never run is picked up at any hour. Clients are claimed in the database,
 * so two runs never work on the same client. At 8am it sends the morning email.
 */
export async function GET(request: Request) {
  if (request.headers.get("authorization") !== `Bearer ${env.cronSecret}`) return new Response("Unauthorized", { status: 401 });
  if (!seoEnv.on()) return Response.json({ ok: true, off: true });

  const started = Date.now();
  const left = () => 240_000 - (Date.now() - started);
  const hour = londonHour();
  const log: string[] = [];

  try {
    // Once a day, link any Search Console property or Business Profile shared since yesterday, before the runs start.
    if ((await kvGet<string>("autolink:day")) !== todayLondon()) {
      await kvSet("autolink:day", todayLondon());
      const r = await autoLink().catch((e) => ({ linked: [], error: e instanceof Error ? e.message : String(e) }));
      log.push(`autolink: ${r.linked.join(", ") || "nothing new"}${r.error ? ` (${r.error})` : ""}`);
    }
    // Daily runs start at 5am. A client that has never run gets its first audit on the next tick, whatever the hour.
    {
      while (left() > 90_000) {
        const { data: ids, error } = await db().rpc("claim_seo_runs", { p_today: todayLondon(), p_limit: 1, p_first_only: hour < 5 });
        if (error) {
          log.push(`claim failed: ${error.message}`);
          break;
        }
        const id = (ids as string[] | null)?.[0];
        if (!id) break;
        try {
          const out = await runClient(id, "daily", started + 215_000);
          log.push(`${id}: ${out.join("; ") || "ok"}`);
        } catch (err) {
          log.push(`${id} failed: ${err instanceof Error ? err.message : String(err)}`);
          await db().from("seo_settings").update({ run_claimed_at: null }).eq("client_id", id);
        }
      }
    }
    // Pull requests waiting on a preview build move along every hour, unless everything is paused.
    if (left() > 30_000 && !(await globalPaused())) {
      const open = (await listActions({ statuses: ["new", "approved"], limit: 300 })).filter((a) => a.apply?.prNumber && (a.apply.build !== "ok" || a.status === "approved" || !a.apply.visual));
      for (const a of open.slice(0, 8)) {
        if (left() < 20_000) break;
        log.push(`PR ${a.apply!.prNumber}: ${await progressPr(a.id).catch((e) => (e instanceof Error ? e.message : String(e)))}`);
      }
    }
    // Client blogs: a new post on each scheduled day (Monday and Thursday at 7am by default), and the first one straight away.
    if (left() > 60_000) {
      for (const st of (await allSettings()).filter((x) => x.config.blog?.enabled)) {
        if (left() < 60_000) break;
        const local = zonedParts(new Date(), "Europe/London");
        const { count } = await db().from("blog_posts").select("id", { count: "exact", head: true }).eq("client_id", st.client_id);
        const first = !count;
        if (!first && !dueNow(local, st.config.blog?.days, st.config.blog?.hour)) continue;
        await once(st.client_id, first ? "blog_first_post" : `blog_${local.ymd}`, async () => {
          const out = await publishNextPost(st.client_id);
          log.push(`blog ${st.client_id}: ${out}`);
          if (!out.startsWith("published")) throw new Error(out); // releases the slot so the next hour tries again
        }).catch((err) => log.push(`blog ${st.client_id} failed: ${err instanceof Error ? err.message : String(err)}`));
      }
    }
    if (hour === 8) log.push(`morning email: ${await morningEmail()}`);
    if (hour === 4) await prune();
  } catch (err) {
    log.push(`cron error: ${err instanceof Error ? err.message : String(err)}`);
  }
  return Response.json({ ok: true, hour, ms: Date.now() - started, log });
}
