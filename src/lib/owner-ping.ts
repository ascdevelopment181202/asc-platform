import "server-only";
import { env } from "./env";
import { normalizePhone } from "./phone";
import { db, type Client } from "./supabase";
import { toGsm } from "./sms-text";

export type OwnerPing = { title: string; body: string; url?: string };

const DAILY_CAP = 40; // a runaway loop can't text an owner all day
// tel: and other non-web links can't go in a text (they came out as "https://app...tel:+44..."), so they're left out.
const absolute = (url?: string) => (!url ? "" : /^https?:\/\//.test(url) ? url : url.startsWith("/") ? `${env.appUrl}${url}` : "");
// WhatsApp template variables can't hold new lines, tabs or runs of spaces.
const oneLine = (s: string, max: number) => s.replace(/\s+/g, " ").trim().slice(0, max) || "-";

/** WhatsApp needs a registered sender and one approved template: "{{1}}" title, "{{2}}" detail, "{{3}}" link. */
export const whatsappReady = () => !!process.env.TWILIO_WHATSAPP_FROM?.trim() && !!process.env.TWILIO_WHATSAPP_TEMPLATE_SID?.trim();

export async function twilioPost(params: URLSearchParams): Promise<string> {
  const auth = Buffer.from(`${env.twilioAccountSid}:${env.twilioAuthToken}`).toString("base64");
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${env.twilioAccountSid}/Messages.json`, {
    method: "POST",
    headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: params,
    cache: "no-store",
  });
  const json = (await res.json().catch(() => ({}))) as { sid?: string; message?: string; code?: number };
  if (!res.ok || !json.sid) throw new Error(`Twilio ${json.code ?? res.status}: ${json.message ?? "send failed"}`);
  return json.sid;
}

/**
 * Pings the business owner's own phone: WhatsApp first, a plain text if WhatsApp isn't set up or fails.
 * Only for clients with owner_ping switched on. Never throws.
 */
export async function pingOwner(c: Client, msg: OwnerPing): Promise<{ ok: boolean; channel: "whatsapp" | "sms" | "none"; error?: string }> {
  const mode = c.owner_ping ?? "off";
  if (mode === "off") return { ok: false, channel: "none" };
  const to = normalizePhone(c.owner_mobile, c.country);
  const link = absolute(msg.url);
  const log = (channel: string, status: string, error?: string, sid?: string) =>
    db().from("owner_pings").insert({ client_id: c.id, channel, title: msg.title.slice(0, 200), body: msg.body.slice(0, 500), status, error: error?.slice(0, 300) ?? null, twilio_sid: sid ?? null });
  try {
    if (!to) {
      await log("none", "skipped", "No owner mobile saved");
      return { ok: false, channel: "none", error: "No owner mobile saved" };
    }
    const since = new Date(Date.now() - 86400_000).toISOString();
    const { count } = await db().from("owner_pings").select("id", { count: "exact", head: true }).eq("client_id", c.id).in("status", ["sent", "delivered", "undelivered"]).gte("created_at", since);
    if ((count ?? 0) >= DAILY_CAP) {
      await log("none", "skipped", "Daily cap reached");
      return { ok: false, channel: "none", error: "Daily cap reached" };
    }

    let waError = "";
    if (mode === "whatsapp" && whatsappReady()) {
      try {
        const from = process.env.TWILIO_WHATSAPP_FROM!.trim();
        const sid = await twilioPost(
          new URLSearchParams({
            From: from.startsWith("whatsapp:") ? from : `whatsapp:${from}`,
            To: `whatsapp:${to}`,
            ContentSid: process.env.TWILIO_WHATSAPP_TEMPLATE_SID!.trim(),
            ContentVariables: JSON.stringify({ "1": oneLine(msg.title, 120), "2": oneLine(msg.body, 400), "3": link || env.appUrl }),
          }),
        );
        await log("whatsapp", "sent", undefined, sid);
        return { ok: true, channel: "whatsapp" };
      } catch (err) {
        waError = err instanceof Error ? err.message : String(err);
        console.error("WhatsApp ping failed, falling back to text", c.id, waError);
      }
    }

    // Text fallback: from the client's own number, or ASC's shared alerts number.
    const from = c.twilio_number || process.env.TWILIO_ALERTS_FROM?.trim();
    if (!from && !c.messaging_service_sid) {
      const error = waError || "No WhatsApp sender or text number set up yet";
      await log("none", "skipped", error);
      return { ok: false, channel: "none", error };
    }
    const text = toGsm([msg.title, msg.body, link].filter(Boolean).join("\n")).slice(0, 320);
    const params = new URLSearchParams({ To: to, Body: text, StatusCallback: `${env.appUrl}/api/twilio/status` });
    if (c.twilio_number && c.messaging_service_sid) params.set("MessagingServiceSid", c.messaging_service_sid);
    else params.set("From", from!);
    const sid = await twilioPost(params);
    await log("sms", "sent", waError || undefined, sid);
    return { ok: true, channel: "sms" };
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    console.error("Owner ping failed", c.id, error);
    await log("none", "failed", error).then(undefined, () => null);
    return { ok: false, channel: "none", error };
  }
}
