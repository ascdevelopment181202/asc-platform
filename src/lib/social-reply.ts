import "server-only";
import { db, type Client } from "./supabase";
import { bumpConversation, type Contact } from "./sms";
import { pagesForClient, parseSocialKey, sendSocial } from "./meta";

/** Replies to a Facebook or Instagram customer from the client's Page, and logs it in the thread like a sent text. */
export async function replySocial(c: Client, contact: Pick<Contact, "id" | "phone">, body: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const who = parseSocialKey(contact.phone);
  if (!who) return { ok: false, error: "This isn't a Facebook or Instagram conversation." };
  const pages = await pagesForClient(c.id);
  const page = who.channel === "instagram" ? pages.find((p) => p.ig_user_id) : pages[0];
  if (!page) return { ok: false, error: "The Facebook Page isn't connected any more. Ask ASC to reconnect it." };
  const text = body.trim().slice(0, 2000);
  const { data: log } = await db()
    .from("sms_log")
    .insert({ client_id: c.id, contact_id: contact.id, to_number: contact.phone, body: text, kind: "manual", segments: 0, channel: who.channel })
    .select("id")
    .single<{ id: string }>();
  const sent = await sendSocial(page, who.id, text);
  if (!sent.ok) {
    if (log) await db().from("sms_log").update({ status: "failed", error: sent.error }).eq("id", log.id);
    return { ok: false, error: sent.error };
  }
  if (log) await db().from("sms_log").update({ status: "sent", twilio_message_sid: null }).eq("id", log.id);
  await bumpConversation(contact.id, text, "outbound", false);
  return { ok: true };
}
