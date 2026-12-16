import "server-only";
import { db, type Client } from "./supabase";
import { twilioPost } from "./owner-ping";
import { leadWhatsAppConfig, templateFirstName, type LeadWhatsAppConfig } from "./lead-whatsapp-config";

export { leadWhatsAppConfig, type LeadWhatsAppConfig };

/** Sends an approved template through the Meta WhatsApp Cloud API from the client's own number. Returns the message id. */
async function metaSend(cfg: Extract<LeadWhatsAppConfig, { provider: "meta" }>, to: string, first: string): Promise<string> {
  const token = process.env[cfg.tokenEnv];
  if (!token) throw new Error(`Missing env ${cfg.tokenEnv}`);
  const res = await fetch(`https://graph.facebook.com/v21.0/${cfg.phoneNumberId}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to: to.replace(/^\+/, ""),
      type: "template",
      template: { name: cfg.template, language: { code: cfg.lang }, components: [{ type: "body", parameters: [{ type: "text", text: first }] }] },
    }),
  });
  const json = (await res.json().catch(() => ({}))) as { messages?: { id: string }[]; error?: { message?: string } };
  if (!res.ok || !json.messages?.[0]?.id) throw new Error(json.error?.message || `Meta ${res.status}`);
  return json.messages[0].id;
}

/** Sends an approved template ({{1}} first name, Twilio also {{2}} business) and returns the message id and a log label. Throws on failure. */
export async function sendWhatsAppTemplate(cfg: LeadWhatsAppConfig, to: string, first: string, business: string): Promise<{ sid: string; label: string }> {
  if (cfg.provider === "meta") return { sid: await metaSend(cfg, to, first), label: `[WhatsApp template ${cfg.template}] ${first}` };
  const vars = JSON.stringify({ 1: first, 2: business.slice(0, 60) });
  const sid = await twilioPost(new URLSearchParams({ From: `whatsapp:${cfg.from}`, To: `whatsapp:${to}`, ContentSid: cfg.contentSid, ContentVariables: vars }));
  return { sid, label: `[WhatsApp template ${cfg.contentSid}] ${vars}` };
}

/**
 * Instant WhatsApp reply to a new lead from the business's own number, using its approved template.
 * Twilio templates get {{1}} first name and {{2}} business name; Meta templates get {{1}} first name. Never throws.
 */
export async function sendLeadWhatsApp(p: { client: Client; cfg: LeadWhatsAppConfig; to: string; customerName: string; business: string; contactId: string | null }): Promise<boolean> {
  const first = templateFirstName(p.customerName);
  try {
    const { sid, label } = await sendWhatsAppTemplate(p.cfg, p.to, first, p.business);
    await db().from("sms_log").insert({ client_id: p.client.id, contact_id: p.contactId, to_number: p.to, body: label, kind: "lead_thanks", segments: 0, twilio_message_sid: sid, status: "sent", channel: "whatsapp" }).then(undefined, () => null);
    return true;
  } catch (err) {
    console.error("Lead WhatsApp reply failed", p.client.id, err instanceof Error ? err.message : err);
    return false;
  }
}
