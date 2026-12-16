import { isWhatsAppStop, waToE164 } from "@/lib/campaign-whatsapp-pure";
import { optOutWhatsApp } from "@/lib/campaign-whatsapp";
import { after } from "next/server";
import { db, type Client } from "@/lib/supabase";
import { notifyClient } from "@/lib/push";
import { bumpConversation, cancelPendingReviews, upsertContact } from "@/lib/sms";
import { customerMessage } from "@/lib/lead-flow";
import { metaEnv, pageById, pageByInstagram, socialKey, socialName, validMetaSignature, channelLabel, type MetaPage, type SocialChannel } from "@/lib/meta";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Meta checks the endpoint once when the webhook is set up. */
export async function GET(request: Request) {
  const u = new URL(request.url);
  if (u.searchParams.get("hub.mode") === "subscribe" && metaEnv.verifyToken && u.searchParams.get("hub.verify_token") === metaEnv.verifyToken) {
    return new Response(u.searchParams.get("hub.challenge") ?? "", { status: 200 });
  }
  return new Response("Forbidden", { status: 403 });
}

type MessagingEvent = {
  sender?: { id: string };
  recipient?: { id: string };
  timestamp?: number;
  message?: { mid?: string; text?: string; is_echo?: boolean; is_deleted?: boolean; attachments?: { type?: string }[] };
  postback?: { title?: string; payload?: string; mid?: string };
};
type Payload = { object?: string; entry?: { id: string; messaging?: MessagingEvent[] }[] };

/** A customer messaged a client's Facebook Page or Instagram account. */
export async function POST(request: Request) {
  const raw = await request.text();
  if (!validMetaSignature(raw, request.headers.get("x-hub-signature-256"), metaEnv.appSecret)) return new Response("Forbidden", { status: 403 });
  let body: Payload;
  try {
    body = JSON.parse(raw) as Payload;
  } catch {
    return new Response("ok");
  }
  if (body.object === "whatsapp_business_account") {
    await whatsAppOptOuts(body as unknown as WaPayload).catch((err) => console.error("WhatsApp opt-out failed", err instanceof Error ? err.message : err));
    return new Response("ok");
  }
  const channel: SocialChannel | null = body.object === "page" ? "messenger" : body.object === "instagram" ? "instagram" : null;
  if (!channel) return new Response("ok");

  for (const entry of body.entry ?? []) {
    const page = channel === "messenger" ? await pageById(entry.id) : await pageByInstagram(entry.id);
    if (!page) {
      console.warn("Meta message for an unconnected account", channel, entry.id);
      continue;
    }
    for (const ev of entry.messaging ?? []) {
      try {
        await handleEvent(page, channel, entry.id, ev);
      } catch (err) {
        console.error("Meta message failed", channel, entry.id, err instanceof Error ? err.message : err);
      }
    }
  }
  // Meta retries anything that isn't a quick 200, so always answer ok once the signature checks out.
  return new Response("ok");
}

async function handleEvent(page: MetaPage, channel: SocialChannel, accountId: string, ev: MessagingEvent) {
  const sender = ev.sender?.id;
  if (!sender || sender === accountId || sender === page.page_id) return; // our own messages
  if (ev.message?.is_echo || ev.message?.is_deleted) return;
  const text = (ev.message?.text ?? ev.postback?.title ?? "").trim();
  const attach = ev.message?.attachments?.length ? `(sent ${ev.message.attachments.length === 1 ? `a ${ev.message.attachments[0].type ?? "file"}` : `${ev.message.attachments.length} files`})` : "";
  const bodyText = [text, attach].filter(Boolean).join(" ") || "(no text)";
  const mid = ev.message?.mid ?? ev.postback?.mid ?? null;

  const { data: client } = await db().from("clients").select("*").eq("id", page.client_id).maybeSingle<Client>();
  if (!client) return;

  const key = socialKey(channel, sender);
  let contact = await upsertContact(client.id, key);
  if (!contact.name || contact.channel !== channel) {
    const name = contact.name ?? (await socialName(page, channel, sender));
    await db().from("contacts").update({ channel, ...(name ? { name } : {}) }).eq("id", contact.id);
    contact = { ...contact, channel, name: name ?? contact.name };
  }

  const { data: reply } = await db()
    .from("replies")
    .insert({ client_id: client.id, contact_id: contact.id, from_number: key, body: bodyText, channel, meta_message_id: mid })
    .select("id")
    .single<{ id: string }>();
  if (!reply) return; // Meta resent one we already have

  await bumpConversation(contact.id, bodyText, "inbound", true);
  await cancelPendingReviews(contact.id, "replied");
  // Lead flow: photos sent on Messenger or Instagram count towards what we need to quote.
  const photoCount = (ev.message?.attachments ?? []).filter((a) => a.type === "image").length;
  const { count: prior } = await db().from("replies").select("id", { count: "exact", head: true }).eq("contact_id", contact.id);
  after(() => customerMessage({ client, channel, sourceRef: `reply:${reply.id}`, contactId: contact.id, name: contact.name, text: text, photoCount, createIfNew: (prior ?? 0) <= 1 }));
  const who = contact.name ?? `Someone on ${channelLabel(channel)}`;
  after(() => notifyClient(client.id, { title: `${who} (${channelLabel(channel)})`, body: bodyText, url: `/m/${client.dashboard_token}/c/${contact.id}`, tag: contact.id }));
}

type WaPayload = {
  entry?: { changes?: { value?: { metadata?: { phone_number_id?: string }; messages?: { from?: string; type?: string; text?: { body?: string }; button?: { text?: string; payload?: string }; interactive?: { button_reply?: { title?: string } } }[] } }[] }[];
};

/** A customer replied STOP (or tapped Meta's "Stop promotions") to a WhatsApp campaign: stop sending them campaigns. */
async function whatsAppOptOuts(body: WaPayload) {
  for (const entry of body.entry ?? []) {
    for (const change of entry.changes ?? []) {
      const phoneNumberId = change.value?.metadata?.phone_number_id;
      if (!phoneNumberId) continue;
      for (const m of change.value?.messages ?? []) {
        const said = m.text?.body ?? m.button?.text ?? m.button?.payload ?? m.interactive?.button_reply?.title ?? "";
        if (m.from && isWhatsAppStop(said)) await optOutWhatsApp(phoneNumberId, waToE164(m.from));
      }
    }
  }
}
