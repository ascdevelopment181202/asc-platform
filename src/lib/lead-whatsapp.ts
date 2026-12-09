import "server-only";
import { db, type Client } from "./supabase";
import { twilioPost } from "./owner-ping";

/** Per-client setting in seo_settings.config.leadWhatsApp: the client's own WhatsApp sender and an approved template. */
export type LeadWhatsAppConfig = { from: string; contentSid: string };

export const leadWhatsAppConfig = (config: unknown): LeadWhatsAppConfig | null => {
  const c = (config as { leadWhatsApp?: Partial<LeadWhatsAppConfig> } | null)?.leadWhatsApp;
  return c?.from && /^\+\d{8,15}$/.test(c.from) && c?.contentSid && /^HX[0-9a-f]{32}$/i.test(c.contentSid) ? { from: c.from, contentSid: c.contentSid } : null;
};

/**
 * Instant WhatsApp reply to a new lead from the business's own number, using its approved template.
 * Template variables: {{1}} the customer's first name, {{2}} the business name. Never throws.
 */
export async function sendLeadWhatsApp(p: { client: Client; cfg: LeadWhatsAppConfig; to: string; customerName: string; business: string; contactId: string | null }): Promise<boolean> {
  const first = (p.customerName.split(/\s+/)[0] || "there").slice(0, 40);
  const vars = JSON.stringify({ 1: first, 2: p.business.slice(0, 60) });
  try {
    const sid = await twilioPost(new URLSearchParams({ From: `whatsapp:${p.cfg.from}`, To: `whatsapp:${p.to}`, ContentSid: p.cfg.contentSid, ContentVariables: vars }));
    await db().from("sms_log").insert({ client_id: p.client.id, contact_id: p.contactId, to_number: p.to, body: `[WhatsApp template ${p.cfg.contentSid}] ${vars}`, kind: "lead_thanks", segments: 0, twilio_message_sid: sid, status: "sent", channel: "whatsapp" }).then(undefined, () => null);
    return true;
  } catch (err) {
    console.error("Lead WhatsApp reply failed", p.client.id, err instanceof Error ? err.message : err);
    return false;
  }
}
