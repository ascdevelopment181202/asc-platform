import { db } from "./supabase";
import { GRAPH } from "./meta";
import { metaCapiConfig, type MetaCapiConfig } from "./meta-capi-pure";

export * from "./meta-capi-pure";

export async function clientCapi(clientId: string): Promise<MetaCapiConfig | null> {
  const { data } = await db().from("seo_settings").select("config").eq("client_id", clientId).maybeSingle<{ config: unknown }>();
  return metaCapiConfig(data?.config);
}

/**
 * Sends one event to the client's Meta dataset and logs it. Never throws: a Meta outage must not lose a lead.
 * With a Monday item id, a stage that already went through is not sent again.
 */
export async function sendCapiEvent(p: {
  clientId: string; cfg: MetaCapiConfig; eventName: string; eventId: string; actionSource: "website" | "system_generated";
  userData: Record<string, unknown>; customData?: Record<string, unknown>; url?: string; enquiryId?: string | null; mondayItemId?: string | null; eventTime?: number;
}): Promise<{ ok: boolean; detail: string }> {
  if (p.mondayItemId) {
    const { count } = await db().from("capi_events").select("id", { count: "exact", head: true }).eq("client_id", p.clientId).eq("monday_item_id", p.mondayItemId).eq("event_name", p.eventName).eq("ok", true);
    if ((count ?? 0) > 0) return { ok: true, detail: "already sent" };
  }
  const token = process.env[p.cfg.tokenEnv];
  let ok = false, detail = "";
  if (!token) detail = `${p.cfg.tokenEnv} is not set`;
  else {
    const event: Record<string, unknown> = {
      event_name: p.eventName, event_time: Math.floor((p.eventTime ?? Date.now()) / 1000), event_id: p.eventId, action_source: p.actionSource,
      user_data: p.userData, custom_data: { ...(p.actionSource === "system_generated" ? { event_source: "crm", lead_event_source: "ASC CRM" } : {}), ...(p.customData ?? {}) },
    };
    if (p.url) event.event_source_url = p.url;
    try {
      const r = await fetch(`${GRAPH}/${p.cfg.datasetId}/events?access_token=${encodeURIComponent(token)}`, {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ data: [event], ...(p.cfg.testCode ? { test_event_code: p.cfg.testCode } : {}) }), cache: "no-store",
      });
      const j = (await r.json().catch(() => null)) as { events_received?: number; error?: { message?: string } } | null;
      ok = r.ok && (j?.events_received ?? 0) > 0;
      detail = ok ? `received ${j?.events_received}` : (j?.error?.message ?? `HTTP ${r.status}`).slice(0, 300);
    } catch (err) {
      detail = (err instanceof Error ? err.message : String(err)).slice(0, 300);
    }
  }
  await db().from("capi_events").insert({ client_id: p.clientId, enquiry_id: p.enquiryId ?? null, monday_item_id: p.mondayItemId ?? null, event_name: p.eventName, event_id: p.eventId, ok, detail }).then(undefined, () => null);
  if (!ok) console.error("Meta CAPI", p.clientId, p.eventName, detail);
  return { ok, detail };
}
