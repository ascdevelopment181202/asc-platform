import { timingSafeEqual } from "node:crypto";
import { db, type Client } from "@/lib/supabase";
import { mondaySettings } from "@/lib/monday";
import { pingOwner } from "@/lib/owner-ping";
import { col, isMetaLead, metaLeadPing, type MondayItem } from "@/lib/monday-lead-pure";
import { clientCapi, moneyValue, sendCapiEvent, stageFor, userData, type MetaClick } from "@/lib/meta-capi";
import { normalizePhone } from "@/lib/phone";

export const runtime = "nodejs";
export const maxDuration = 30;

const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

async function fetchItem(token: string, id: string): Promise<MondayItem | null> {
  const r = await fetch("https://api.monday.com/v2", {
    method: "POST",
    headers: { Authorization: token, "Content-Type": "application/json", "API-Version": "2024-10" },
    body: JSON.stringify({ query: "query ($id: [ID!]) { items(ids: $id) { id name board { id } group { title } column_values { id text column { title } } } }", variables: { id: [id] } }),
    cache: "no-store",
  });
  const j = (await r.json().catch(() => null)) as { data?: { items?: MondayItem[] } } | null;
  return j?.data?.items?.[0] ?? null;
}

type MondayEvent = { type?: string; pulseId?: number | string; boardId?: number | string; destGroupId?: string; columnType?: string; value?: { label?: { text?: string } } | null };

/**
 * Sends the CRM stage to Meta's Conversions API (when the client has it set up), matched to the lead by the
 * ad click saved with the website enquiry, the Facebook lead ID for lead-form leads, and hashed phone/email.
 */
async function stageEvent(clientId: string, token: string, itemId: string, ev: MondayEvent) {
  const cfg = await clientCapi(clientId).catch(() => null);
  if (!cfg) return Response.json({ ok: true, skipped: "Meta CAPI not set up" });
  const item = await fetchItem(token, itemId);
  if (!item) return Response.json({ ok: true, skipped: "item not found" });
  const isStatus = /status|color/.test(ev.columnType ?? "") || ev.type === "update_column_value";
  const label = (isStatus ? ev.value?.label?.text : item.group?.title) ?? "";
  const stage = stageFor(label);
  if (!stage) return Response.json({ ok: true, skipped: `no Meta event for "${label.slice(0, 60)}"` });

  const { data: enq } = await db().from("enquiries").select("id, created_at, name, phone, email, postcode, meta").eq("client_id", clientId).eq("monday_item_id", itemId).maybeSingle<{ id: string; created_at: string; name: string; phone: string | null; email: string | null; postcode: string | null; meta: MetaClick | null }>();
  const { data: client } = await db().from("clients").select("country").eq("id", clientId).maybeSingle<{ country: "GB" | "US" | null }>();
  const country = client?.country || "GB";
  const phone = enq?.phone || col(item, /^phone$/i);
  const value = stage === "Purchase" ? moneyValue(col(item, /value|price|amount|total|quote/i)) : null;
  const res = await sendCapiEvent({
    clientId, cfg, eventName: stage, eventId: `${itemId}-${stage}`, actionSource: "system_generated", mondayItemId: itemId, enquiryId: enq?.id ?? null,
    userData: userData({ email: enq?.email || col(item, /e-?mail/i), phoneE164: normalizePhone(phone, country), name: enq?.name || item.name, postcode: enq?.postcode || col(item, /postcode/i), country, externalId: enq?.id ?? null, leadId: col(item, /meta lead id|lead id/i), click: enq?.meta ? { fbc: enq.meta.fbc, fbp: enq.meta.fbp } : null }),
    customData: { stage: label.slice(0, 80), ...(value ? { value, currency: "GBP" } : {}), ...(col(item, /service/i) ? { content_name: col(item, /service/i) } : {}) },
  });
  return Response.json({ ok: res.ok, stage, detail: res.detail });
}

/**
 * Monday.com webhook (create_item) for a client's leads board: ?c=<client id>&k=<monday.webhookKey>.
 * create_item: when the new item is a Facebook/Instagram lead, pings the owner's WhatsApp (text fallback) once.
 * move to group / status change: sends that CRM stage to Meta (see stageEvent).
 */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { challenge?: string; event?: MondayEvent } | null;
  if (body?.challenge) return Response.json({ challenge: body.challenge });

  const u = new URL(request.url);
  const clientId = u.searchParams.get("c") ?? "";
  const key = u.searchParams.get("k") ?? "";
  const s = clientId ? await mondaySettings(clientId).catch(() => null) : null;
  const want = (s as { webhookKey?: string } | null)?.webhookKey ?? "";
  if (!s?.token || !want || !same(key, want)) return Response.json({ ok: false }, { status: 403 });

  const itemId = String(body?.event?.pulseId ?? "");
  if (!/^\d+$/.test(itemId)) return Response.json({ ok: true, skipped: "no item" });

  // A lead moved to another group, or its status changed: tell Meta how far it got.
  const type = body?.event?.type ?? "create_pulse";
  if (type !== "create_pulse") return stageEvent(clientId, s.token, itemId, body!.event!);

  // Monday's Facebook integration can fill the columns a moment after the item is created.
  let item: MondayItem | null = null;
  for (let i = 0; i < 4; i++) {
    item = await fetchItem(s.token, itemId);
    if (item && isMetaLead(item)) break;
    await new Promise((r) => setTimeout(r, 3000));
  }
  if (!item || !isMetaLead(item)) return Response.json({ ok: true, skipped: "not a Meta lead" });

  const { data: client } = await db().from("clients").select("*").eq("id", clientId).maybeSingle<Client>();
  if (!client) return Response.json({ ok: false }, { status: 404 });

  const since = new Date(Date.now() - 86400_000).toISOString();
  const { count } = await db().from("owner_pings").select("id", { count: "exact", head: true }).eq("client_id", clientId).like("body", `%[m${itemId}]%`).gte("created_at", since);
  if ((count ?? 0) > 0) return Response.json({ ok: true, skipped: "already sent" });

  const ping = metaLeadPing(item, "monday.com");
  const res = await pingOwner(client, { ...ping, body: `${ping.body} [m${itemId}]` });
  return Response.json({ ok: res.ok, channel: res.channel });
}

/**
 * One-off setup, same key as the webhook: GET ?c=&k=&setup=1 registers Monday webhooks for
 * "moved to a group" and "status changed" on the client's board, pointing back here. Safe to repeat.
 */
export async function GET(request: Request) {
  const u = new URL(request.url);
  const clientId = u.searchParams.get("c") ?? "";
  const key = u.searchParams.get("k") ?? "";
  const s = clientId ? await mondaySettings(clientId).catch(() => null) : null;
  const want = (s as { webhookKey?: string } | null)?.webhookKey ?? "";
  if (!s?.token || !s.boardId || !want || !same(key, want)) return Response.json({ ok: false }, { status: 403 });

  // ?capi=1 sends one harmless custom event to the client's Meta dataset to prove the token works.
  if (u.searchParams.get("capi") === "1") {
    const cfg = await clientCapi(clientId).catch(() => null);
    if (!cfg) return Response.json({ ok: false, error: "Meta CAPI not set up" });
    const res = await sendCapiEvent({ clientId, cfg, eventName: "ConnectionTest", eventId: `test-${Date.now()}`, actionSource: "system_generated", userData: userData({ externalId: `asc-test-${clientId}`, country: "GB" }) });
    return Response.json(res);
  }
  if (u.searchParams.get("setup") !== "1") return Response.json({ ok: false }, { status: 403 });

  const gql = async (query: string, variables: Record<string, unknown>) => {
    const r = await fetch("https://api.monday.com/v2", { method: "POST", headers: { Authorization: s.token!, "Content-Type": "application/json", "API-Version": "2024-10" }, body: JSON.stringify({ query, variables }), cache: "no-store" });
    return (await r.json().catch(() => null)) as { data?: Record<string, unknown>; errors?: { message: string }[] } | null;
  };
  const target = `${u.origin}/api/monday/webhook?c=${clientId}&k=${want}`;
  const existing = await gql("query ($b: ID!) { webhooks(board_id: $b) { id event config } }", { b: s.boardId });
  const have = new Set(((existing?.data?.webhooks as { event: string }[] | undefined) ?? []).map((w) => w.event));
  const out: Record<string, string> = {};
  for (const event of ["item_moved_to_any_group", "change_status_column_value"]) {
    if (have.has(event)) { out[event] = "already there"; continue; }
    const made = await gql("mutation ($b: ID!, $url: String!, $e: WebhookEventType!) { create_webhook(board_id: $b, url: $url, event: $e) { id } }", { b: s.boardId, url: target, e: event });
    out[event] = (made?.data?.create_webhook as { id?: string } | undefined)?.id ? `created ${(made!.data!.create_webhook as { id: string }).id}` : (made?.errors?.[0]?.message ?? "failed");
  }
  return Response.json({ ok: true, webhooks: out });
}
