import "server-only";
import { db, type Client } from "./supabase";
import { isTextable } from "./phone";
import { businessName, countryOf, type Contact } from "./sms";
import { sendWhatsAppTemplate } from "./lead-whatsapp";
import { templateFirstName } from "./lead-whatsapp-config";
import { campaignWhatsAppConfig, dailyCostGbp, dripSlots, estimateCostGbp, sendSlots, ukDate } from "./campaign-whatsapp-pure";
import { notifyAdmin } from "./email";

export const WA_MAX_RECIPIENTS = 5000;

export async function campaignWhatsApp(clientId: string) {
  const { data } = await db().from("seo_settings").select("config").eq("client_id", clientId).maybeSingle<{ config: unknown }>();
  return campaignWhatsAppConfig(data?.config);
}

/** Past customers (job done or paid) with a mobile number who haven't opted out. Same person once. */
export async function pastCustomers(c: Client, tag = "") {
  const rows: Contact[] = [];
  for (let from = 0; ; from += 1000) {
    let q = db().from("contacts").select("*").eq("client_id", c.id).is("opted_out_at", null).in("stage", ["done", "paid"]).order("created_at").range(from, from + 999);
    if (tag) q = q.contains("tags", [tag]);
    const { data } = await q.returns<Contact[]>();
    rows.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  const country = countryOf(c);
  const seen = new Set<string>();
  const recipients = rows.filter((ct) => {
    if (!isTextable(ct.phone, country) || seen.has(ct.phone)) return false;
    seen.add(ct.phone);
    return true;
  });
  return { recipients, total: rows.length, skippedNoMobile: rows.length - recipients.length };
}

/** Saves a WhatsApp campaign as awaiting approval. Nothing is queued or sent until approveWhatsAppCampaign. */
export async function draftWhatsAppCampaign(c: Client, p: { name: string; preview: string; tag: string; perHour: number; perDay: number | null }) {
  const { recipients } = await pastCustomers(c, p.tag);
  const { data, error } = await db()
    .from("campaigns")
    .insert({ client_id: c.id, name: p.name, body: p.preview, audience: { who: "past", tag: p.tag }, recipients: recipients.length, channel: "whatsapp", status: "awaiting_approval", per_hour: p.perHour, per_day: p.perDay })
    .select("id")
    .single<{ id: string }>();
  if (error || !data) throw error ?? new Error("Couldn't save the campaign");
  await notifyAdmin(`WhatsApp campaign waiting for approval: ${p.name}`, [
    p.perDay
      ? `${businessName(c)}: ${p.perDay} past customers a day from ${recipients.length}, about £${dailyCostGbp(p.perDay)} a day in WhatsApp fees.`
      : `${businessName(c)}: ${recipients.length} past customers, about £${estimateCostGbp(recipients.length)} in WhatsApp fees.`,
    "Approve or cancel it in Admin, Campaigns.",
  ]).catch(() => {});
  return data.id;
}

/** Approve: works out the audience again (so it's current), then queues the messages inside the sending window. */
export async function approveWhatsAppCampaign(id: string, startAt: Date) {
  const { data: camp } = await db().from("campaigns").select("*").eq("id", id).maybeSingle<{ id: string; client_id: string; status: string; per_hour: number; per_day: number | null; audience: { tag?: string } }>();
  if (!camp || camp.status !== "awaiting_approval") throw new Error("This campaign isn't waiting for approval.");
  const { data: c } = await db().from("clients").select("*").eq("id", camp.client_id).single<Client>();
  if (!c) throw new Error("Client not found.");
  if (!(await campaignWhatsApp(c.id))) throw new Error("This client has no approved WhatsApp campaign template set up yet, so nothing can send.");
  const { recipients } = await pastCustomers(c, camp.audience?.tag ?? "");
  if (!recipients.length) throw new Error("No past customers with a mobile number to send to.");
  if (camp.per_day) {
    // Drip: nothing is queued now; the minute cron adds today's batch each sending day (dripTopUp).
    const { data: ok } = await db().from("campaigns").update({ status: "queued", approved_at: startAt.toISOString(), recipients: recipients.length }).eq("id", id).eq("status", "awaiting_approval").select("id");
    if (!ok?.length) throw new Error("This campaign was already approved or cancelled.");
    return { recipients: recipients.length, first: startAt, last: null };
  }
  if (recipients.length > WA_MAX_RECIPIENTS) throw new Error(`That's ${recipients.length} people; the limit for one campaign is ${WA_MAX_RECIPIENTS}.`);

  const { data: claimed } = await db()
    .from("campaigns")
    .update({ status: "queued", approved_at: new Date().toISOString(), recipients: recipients.length })
    .eq("id", id)
    .eq("status", "awaiting_approval")
    .select("id");
  if (!claimed?.length) throw new Error("This campaign was already approved or cancelled.");

  const slots = sendSlots(startAt, recipients.length, camp.per_hour);
  const rows = recipients.map((ct, i) => ({
    client_id: c.id,
    contact_id: ct.id,
    campaign_id: id,
    channel: "whatsapp",
    body: `[WhatsApp campaign] ${templateFirstName(ct.name ?? "")}`,
    send_at: slots[i].toISOString(),
  }));
  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await db().from("outbox").insert(rows.slice(i, i + 500));
    if (error) throw error;
  }
  return { recipients: recipients.length, first: slots[0], last: slots.at(-1)! as Date | null };
}

/** Cancel a draft, or stop a queued campaign: anything not yet sent is cancelled. */
export async function cancelWhatsAppCampaign(id: string) {
  const now = new Date().toISOString();
  await db().from("campaigns").update({ status: "cancelled", cancelled_at: now }).eq("id", id).in("status", ["awaiting_approval", "queued"]);
  await db().from("outbox").update({ cancelled_at: now }).eq("campaign_id", id).is("sent_at", null).is("cancelled_at", null);
}

/** Sends one queued WhatsApp campaign message. Used by the minute cron. */
export async function sendCampaignWhatsApp(c: Client, o: { id: string; contact_id: string; to: string; name: string | null }) {
  const cfg = await campaignWhatsApp(c.id);
  if (!cfg) return { ok: false as const, error: "no WhatsApp campaign template set up" };
  const first = templateFirstName(o.name ?? "");
  try {
    const { sid, label } = await sendWhatsAppTemplate(cfg, o.to, first, businessName(c));
    await db().from("sms_log").insert({ client_id: c.id, contact_id: o.contact_id, to_number: o.to, body: label, kind: "campaign", segments: 0, twilio_message_sid: sid, status: "sent", channel: "whatsapp" }).then(undefined, () => null);
    return { ok: true as const };
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    await db().from("outbox").update({ error: error.slice(0, 300) }).eq("id", o.id);
    return { ok: false as const, error };
  }
}

export type WaCampaignRow = { id: string; client_id: string; name: string; body: string; status: string; recipients: number; per_hour: number; per_day: number | null; created_at: string; approved_at: string | null; sent: number; queued: number; failed: number; business: string };

export async function listWhatsAppCampaigns(): Promise<WaCampaignRow[]> {
  const { data: camps } = await db().from("campaigns").select("*, clients(business_name, full_name, email)").eq("channel", "whatsapp").order("created_at", { ascending: false }).limit(50);
  const list = (camps ?? []) as (Omit<WaCampaignRow, "sent" | "queued" | "failed" | "business"> & { clients: { business_name: string | null; full_name: string | null; email: string } | null })[];
  if (!list.length) return [];
  const out: WaCampaignRow[] = [];
  for (const camp of list) {
    const count = async (f: (q: ReturnType<typeof base>) => ReturnType<typeof base>) => (await f(base())).count ?? 0;
    const base = () => db().from("outbox").select("id", { count: "exact", head: true }).eq("campaign_id", camp.id);
    const [sent, queued, failed] = await Promise.all([
      count((q) => q.not("sent_at", "is", null).is("error", null)),
      count((q) => q.is("sent_at", null).is("cancelled_at", null)),
      count((q) => q.not("error", "is", null)),
    ]);
    const k = camp.clients;
    out.push({ ...camp, sent, queued, failed, business: k?.business_name || k?.full_name || k?.email || "" });
  }
  return out;
}

/** Inbound WhatsApp "STOP" (or Meta's "Stop promotions" button): opt that number out for the client(s) using this sender. */
export async function optOutWhatsApp(phoneNumberId: string, phone: string) {
  const { data: settings } = await db().from("seo_settings").select("client_id, config").returns<{ client_id: string; config: unknown }[]>();
  const clientIds = (settings ?? []).filter((s) => {
    const cfg = campaignWhatsAppConfig(s.config);
    return cfg?.provider === "meta" && cfg.phoneNumberId === phoneNumberId;
  }).map((s) => s.client_id);
  if (!clientIds.length) return 0;
  const now = new Date().toISOString();
  const { data } = await db().from("contacts").update({ opted_out_at: now }).in("client_id", clientIds).eq("phone", phone).is("opted_out_at", null).select("id");
  if (data?.length) await db().from("outbox").update({ cancelled_at: now }).in("contact_id", data.map((d) => d.id)).is("sent_at", null).is("cancelled_at", null);
  return data?.length ?? 0;
}

/** Contacts this campaign has already been queued for (sent, waiting or cancelled), so a drip never repeats anyone. */
async function alreadyIn(campaignId: string) {
  const ids = new Set<string>();
  for (let from = 0; ; from += 1000) {
    const { data } = await db().from("outbox").select("contact_id").eq("campaign_id", campaignId).range(from, from + 999).returns<{ contact_id: string }[]>();
    for (const r of data ?? []) ids.add(r.contact_id);
    if (!data || data.length < 1000) break;
  }
  return ids;
}

/**
 * Drip campaigns: once per sending day, queue the next per_day past customers who haven't had this message,
 * spread through the rest of the day. New past customers (jobs finished later) are picked up automatically.
 * Called from the minute cron; does nothing outside Mon to Sat, 9am to 6pm UK.
 */
export async function dripTopUp(now = new Date()) {
  const today = ukDate(now);
  if (!dripSlots(now, 1).length) return [];
  const { data: camps } = await db()
    .from("campaigns")
    .select("id, client_id, per_day, audience, last_batch_on, approved_at")
    .eq("channel", "whatsapp")
    .eq("status", "queued")
    .not("per_day", "is", null)
    .or(`last_batch_on.is.null,last_batch_on.lt.${today}`)
    .returns<{ id: string; client_id: string; per_day: number; audience: { tag?: string }; approved_at: string | null }[]>();
  const done: string[] = [];
  for (const camp of camps ?? []) {
    if (camp.approved_at && camp.approved_at > now.toISOString()) continue;
    const { data: claimed } = await db().from("campaigns").update({ last_batch_on: today }).eq("id", camp.id).or(`last_batch_on.is.null,last_batch_on.lt.${today}`).select("id");
    if (!claimed?.length) continue;
    const { data: c } = await db().from("clients").select("*").eq("id", camp.client_id).single<Client>();
    if (!c || !(await campaignWhatsApp(c.id))) continue;
    const seen = await alreadyIn(camp.id);
    const next = (await pastCustomers(c, camp.audience?.tag ?? "")).recipients.filter((r) => !seen.has(r.id)).slice(0, camp.per_day);
    const slots = dripSlots(now, next.length);
    const rows = next.map((ct, i) => ({ client_id: c.id, contact_id: ct.id, campaign_id: camp.id, channel: "whatsapp", body: `[WhatsApp campaign] ${templateFirstName(ct.name ?? "")}`, send_at: slots[i].toISOString() }));
    if (rows.length) await db().from("outbox").insert(rows);
    done.push(`drip ${businessName(c)}: ${rows.length} queued`);
  }
  return done;
}
