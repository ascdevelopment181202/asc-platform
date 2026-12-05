import { env } from "@/lib/env";
import { watchReviews } from "@/lib/review-watch";
import { allSettings } from "@/lib/seo/store";
import { db, type Client } from "@/lib/supabase";
import { clientLabel, createTask, once } from "@/lib/clients";
import { chase24Email, chase48Email, notifyAdmin, sendEmail } from "@/lib/email";
import { firstNameOf, formLink } from "@/lib/onboarding";
import { REPORT_DAYS, reportPeriod, sendReport } from "@/lib/reports";
import type { Site } from "@/lib/sites";
import { gbp, KIND_LABEL, usageThisMonth } from "@/lib/usage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const HOUR = 3600_000;

/**
 * Runs hourly (see vercel.json). Every step is recorded in client_messages,
 * so running it twice never sends anything twice.
 */
export async function GET(request: Request) {
  if (request.headers.get("authorization") !== `Bearer ${env.cronSecret}`) {
    return new Response("Unauthorized", { status: 401 });
  }

  const now = Date.now();
  const log: string[] = [];
  const failures: string[] = [];

  const run = async (c: Client, kind: string, fn: () => Promise<unknown>) => {
    try {
      if (await once(c.id, kind, fn)) log.push(`${kind}: ${clientLabel(c)}`);
    } catch (err) {
      failures.push(`${kind}: ${clientLabel(c)}: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  // 1. Chase clients who paid but haven't sent the onboarding form.
  const { data: waiting } = await db()
    .from("clients")
    .select("*")
    .eq("status", "awaiting_form")
    .is("form_submitted_at", null)
    .returns<Client[]>();

  for (const c of waiting ?? []) {
    const hours = (now - Date.parse(c.paid_at)) / HOUR;
    const p = { firstName: firstNameOf(c), formLink: formLink(c) };
    if (hours >= 24) await run(c, "chase_24", () => sendEmail({ to: c.email, ...chase24Email(p) }));
    if (hours >= 48) await run(c, "chase_48", () => sendEmail({ to: c.email, ...chase48Email(p) }));
    if (hours >= 72) {
      await run(c, "chase_72_call", async () => {
        await createTask(c.id, `Call ${clientLabel(c)} and fill in the onboarding form with them (${c.phone ?? "no phone"})`, new Date());
        await notifyAdmin(`Call needed: ${clientLabel(c)} hasn't sent their form`, [
          `It's been 72 hours since ${clientLabel(c)} paid and the onboarding form isn't in.`,
          `Phone: ${c.phone ?? "not given"}  |  Email: ${c.email}`,
          `Form link to fill in with them: ${formLink(c)}`,
        ]);
      });
    }
  }

  // 2. Flag builds that are close to, or past, the 48-hour deadline.
  const { data: building } = await db()
    .from("clients")
    .select("*")
    .eq("status", "building")
    .not("build_due_at", "is", null)
    .returns<Client[]>();

  for (const c of building ?? []) {
    const left = (Date.parse(c.build_due_at!) - now) / HOUR;
    if (left <= 12 && left > 0) {
      await run(c, "build_due_soon", () =>
        notifyAdmin(`12 hours left to launch ${clientLabel(c)}`, [`The 48-hour build for ${clientLabel(c)} is due in under 12 hours.`, `${env.appUrl}/admin/clients/${c.id}`]),
      );
    }
    if (left <= 0) {
      await run(c, "build_overdue", () =>
        notifyAdmin(`OVERDUE: ${clientLabel(c)} build is past 48 hours`, [`The 48-hour promise for ${clientLabel(c)} has been missed. Launch today and let them know.`, `${env.appUrl}/admin/clients/${c.id}`]),
      );
    }
  }

  // 3. Monthly report for live clients, every 30 days after launch.
  const { data: live } = await db()
    .from("clients")
    .select("*")
    .eq("status", "live")
    .not("launched_at", "is", null)
    .returns<Client[]>();

  for (const c of live ?? []) {
    const n = Math.floor((now - Date.parse(c.launched_at!)) / (REPORT_DAYS * 24 * HOUR));
    if (n < 1) continue;
    const { data: site } = await db().from("sites").select("*").eq("client_id", c.id).maybeSingle<Site>();
    if (!site?.published) continue;
    // Only the latest period, so a client never gets a backlog of old reports.
    await run(c, `report_${n}`, () => sendReport(c, site, reportPeriod(c.launched_at!, n), { first: n === 1 }));
  }

  // Google reviews from Maps, every 4 hours, for clients whose Business Profile isn't connected through Google's API.
  if (new Date(now).getUTCHours() % 4 === 0) {
    const watched = (await allSettings()).filter((x) => x.config.reviewWatch);
    for (const st of watched) {
      const { data: wc } = await db().from("clients").select("*").eq("id", st.client_id).maybeSingle<Client>();
      if (!wc || wc.status === "cancelled") continue;
      await watchReviews(wc).catch((err) => console.error("review watch failed", wc.id, err instanceof Error ? err.message : err));
    }
  }

  // Texting budgets: email you once a month when a client's projected texting passes 80% and 100% of their budget.
  const usage = await usageThisMonth();
  const ym = new Date(now).toISOString().slice(0, 7);
  for (const u of usage) {
    const budget = u.client.sms_budget_gbp == null ? null : Number(u.client.sms_budget_gbp);
    if (!budget) continue;
    const name = u.client.business_name ?? "A client";
    for (const level of [100, 80]) {
      const hit = level === 100 ? u.costGbp >= budget : u.projectedGbp >= budget * (level / 100);
      if (!hit) continue;
      await run({ id: u.client.id, business_name: u.client.business_name } as Client, `sms_budget_${level}_${ym}`, () =>
        notifyAdmin(`${name}: texting ${level === 100 ? "over" : "heading over"} budget`, [
          `${name} has spent ${gbp(u.costGbp)} on texts this month and is heading for ${gbp(u.projectedGbp)}. Budget: ${gbp(budget)}.`,
          `Biggest use: ${Object.entries(u.byKind).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, n]) => `${KIND_LABEL[k] ?? k} (${n})`).join(", ") || "none"}.`,
          `${env.appUrl}/admin/clients/${u.client.id}`,
        ]),
      );
      break; // one email per run: the higher level wins
    }
  }

  if (failures.length) console.error("Chase cron failures", failures);
  return Response.json({ ok: failures.length === 0, done: log, failures });
}
