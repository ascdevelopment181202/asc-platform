import { timingSafeEqual } from "node:crypto";
import { db, type Client } from "@/lib/supabase";
import { mondaySettings } from "@/lib/monday";
import { pingOwner } from "@/lib/owner-ping";
import { isMetaLead, metaLeadPing, type MondayItem } from "@/lib/monday-lead-pure";

export const runtime = "nodejs";
export const maxDuration = 30;

const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

async function fetchItem(token: string, id: string): Promise<MondayItem | null> {
  const r = await fetch("https://api.monday.com/v2", {
    method: "POST",
    headers: { Authorization: token, "Content-Type": "application/json", "API-Version": "2024-10" },
    body: JSON.stringify({ query: "query ($id: [ID!]) { items(ids: $id) { id name board { id } column_values { id text column { title } } } }", variables: { id: [id] } }),
    cache: "no-store",
  });
  const j = (await r.json().catch(() => null)) as { data?: { items?: MondayItem[] } } | null;
  return j?.data?.items?.[0] ?? null;
}

/**
 * Monday.com webhook (create_item) for a client's leads board: ?c=<client id>&k=<monday.webhookKey>.
 * When the new item is a Facebook/Instagram lead, pings the owner's WhatsApp (text fallback) once.
 */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { challenge?: string; event?: { pulseId?: number | string; boardId?: number | string } } | null;
  if (body?.challenge) return Response.json({ challenge: body.challenge });

  const u = new URL(request.url);
  const clientId = u.searchParams.get("c") ?? "";
  const key = u.searchParams.get("k") ?? "";
  const s = clientId ? await mondaySettings(clientId).catch(() => null) : null;
  const want = (s as { webhookKey?: string } | null)?.webhookKey ?? "";
  if (!s?.token || !want || !same(key, want)) return Response.json({ ok: false }, { status: 403 });

  const itemId = String(body?.event?.pulseId ?? "");
  if (!/^\d+$/.test(itemId)) return Response.json({ ok: true, skipped: "no item" });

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
