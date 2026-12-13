import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/supabase";
import { ASSETS_BUCKET } from "@/lib/env";
import { clientLabel } from "@/lib/clients";
import { CHANNEL_LABEL, DETAIL_LABEL, leadFlowConfig, STAGE_LABEL, sweepAction, type Lead, type LeadStage } from "@/lib/lead-flow";
import { loadClient } from "../../../m/[token]/data";
import { Card, Flash, Shell, Stat, ago, btn, btnQuiet, input, when } from "../ui";
import { closeLead, markComplete, recheckLead, saveFacts } from "./actions";

export const dynamic = "force-dynamic";

type Ev = { id: string; kind: string; body: string | null; created_at: string };

const COLUMNS: { stage: LeadStage; hint: string; tone: string }[] = [
  { stage: "new", hint: "Just arrived, being checked", tone: "bg-sky-500" },
  { stage: "needs_info", hint: "Asked for what's missing, chased each morning", tone: "bg-amber-500" },
  { stage: "ready_to_quote", hint: "Everything in. Quote drafting comes in week 2", tone: "bg-emerald-500" },
];

const EV_DOT: Record<string, string> = {
  created: "bg-sky-500", inbound: "bg-sky-500", brochure: "bg-violet-500", asked: "bg-amber-500", chase: "bg-amber-500",
  checked: "bg-neutral-400", stage: "bg-emerald-500", handoff: "bg-rose-500", alert: "bg-[#25d366]", note: "bg-neutral-400", error: "bg-rose-500",
};

/** Window starts for the board's queries, worked out once per request. */
function windows() {
  const now = Date.now();
  const iso = (days: number) => new Date(now - days * 86400_000).toISOString();
  return { board: iso(60), week: iso(7), day: iso(1) };
}

export default async function LeadFlow({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ lead?: string; ok?: string; err?: string }> }) {
  const { token } = await params;
  const c = await loadClient(token);
  if (!c) notFound();
  const sp = await searchParams;
  const tz = c.timezone || "Europe/London";
  const { data: s } = await db().from("seo_settings").select("config").eq("client_id", c.id).maybeSingle<{ config: unknown }>();
  const cfg = leadFlowConfig(s?.config ?? null);
  const page = `/crm/${token}/flow`;

  if (!cfg.enabled) {
    return (
      <Shell token={token} clientId={c.id} business={clientLabel(c)} active="flow" title="Lead flow">
        <Card><p className="text-sm text-neutral-600">The lead flow isn&apos;t switched on for this account yet. Ask ASC to turn it on.</p></Card>
      </Shell>
    );
  }

  const w = windows();
  const { data: rows } = await db().from("leads").select("*").eq("client_id", c.id).in("stage", ["new", "needs_info", "ready_to_quote"]).gte("created_at", w.board).order("created_at", { ascending: false }).limit(300).returns<Lead[]>();
  const leads = rows ?? [];
  const [{ count: week }, { count: chasesToday }] = await Promise.all([
    db().from("leads").select("id", { count: "exact", head: true }).eq("client_id", c.id).gte("created_at", w.week),
    db().from("lead_events").select("id", { count: "exact", head: true }).eq("client_id", c.id).eq("kind", "chase").gte("created_at", w.day),
  ]);

  const selected = sp.lead ? leads.find((l) => l.id === sp.lead) ?? (await db().from("leads").select("*").eq("id", sp.lead).eq("client_id", c.id).maybeSingle<Lead>()).data : null;
  let events: Ev[] = [];
  let photoUrls: string[] = [];
  if (selected) {
    const { data: ev } = await db().from("lead_events").select("id, kind, body, created_at").eq("lead_id", selected.id).order("created_at", { ascending: false }).limit(80).returns<Ev[]>();
    events = ev ?? [];
    if (selected.photos.length) {
      const { data: signed } = await db().storage.from(ASSETS_BUCKET).createSignedUrls(selected.photos.slice(0, 8), 3600);
      photoUrls = (signed ?? []).map((x) => x.signedUrl).filter((u): u is string => !!u);
    }
  }
  const brochureLabel = (key: string | null) => cfg.brochures.find((b) => b.key === key)?.label ?? null;
  const nextStep = (l: Lead) => {
    if (l.stage !== "needs_info") return null;
    if (l.handed_off_at) return `With ${cfg.officeName} to call`;
    const days = cfg.chaseDays[l.chase_count];
    if (days === undefined) return `${cfg.officeName} gets a call task tomorrow`;
    return l.info_requested_at ? `Chase ${l.chase_count + 1} on day ${days}` : null;
  };

  return (
    <Shell token={token} clientId={c.id} business={clientLabel(c)} active="flow" title="Lead flow" subtitle="Every enquiry from the website, WhatsApp, texts, Facebook and email, checked and chased automatically.">
      <Flash ok={sp.ok} err={sp.err} />
      <section className="mb-5 grid gap-3 sm:grid-cols-4">
        <Stat label="New this week" value={week ?? 0} icon="leads" tone="bg-sky-50 text-sky-700" />
        <Stat label="Waiting on the customer" value={leads.filter((l) => l.stage === "needs_info").length} sub="we chase these each morning" icon="bell" tone="bg-amber-50 text-amber-700" />
        <Stat label="Ready to quote" value={leads.filter((l) => l.stage === "ready_to_quote").length} icon="pound" tone="bg-emerald-50 text-emerald-700" />
        <Stat label="Chases sent today" value={chasesToday ?? 0} sub={`sweep runs at ${cfg.sweepHour}:00`} icon="spark" tone="bg-violet-50 text-violet-700" />
      </section>

      <div className={`grid gap-5 ${selected ? "xl:grid-cols-[minmax(0,1fr)_420px]" : ""}`}>
        <div className="grid gap-4 lg:grid-cols-3">
          {COLUMNS.map((col) => {
            const items = leads.filter((l) => l.stage === col.stage);
            return (
              <section key={col.stage} className="min-w-0">
                <div className="mb-2 flex items-center gap-2 px-1">
                  <span className={`h-2 w-2 rounded-full ${col.tone}`} />
                  <h2 className="text-sm font-semibold">{STAGE_LABEL[col.stage]}</h2>
                  <span className="text-xs text-neutral-500">{items.length}</span>
                </div>
                <p className="mb-2 px-1 text-xs text-neutral-500">{col.hint}</p>
                <div className="space-y-2">
                  {items.map((l) => (
                    <Link key={l.id} href={`${page}?lead=${l.id}`} className={`block rounded-xl border bg-white p-3 text-sm shadow-[0_1px_2px_rgba(16,24,40,0.04)] transition hover:border-neutral-300 ${selected?.id === l.id ? "border-neutral-900 ring-1 ring-neutral-900" : "border-neutral-200/80"}`}>
                      <div className="flex items-start gap-2">
                        <p className="min-w-0 flex-1 truncate font-medium">{l.name || l.email || l.phone || "Unknown"}</p>
                        <span className="shrink-0 text-xs text-neutral-400">{ago(l.created_at)}</span>
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-xs text-neutral-600">{l.summary || l.message?.replace(/^\[[^\]]+\]\s*/, "").slice(0, 120) || "No message"}</p>
                      <div className="mt-2 flex flex-wrap gap-1">
                        <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[11px] font-medium text-neutral-700">{CHANNEL_LABEL[l.channel]}</span>
                        {brochureLabel(l.industry) && <span className="rounded-full bg-violet-50 px-2 py-0.5 text-[11px] font-medium text-violet-700">{brochureLabel(l.industry)}</span>}
                        {l.missing.map((d) => <span key={d} className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">No {DETAIL_LABEL[d].toLowerCase()}</span>)}
                        {l.photo_count > 0 && <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">{l.photo_count} photo{l.photo_count === 1 ? "" : "s"}</span>}
                      </div>
                      {nextStep(l) && <p className="mt-2 text-[11px] text-neutral-500">{nextStep(l)}</p>}
                    </Link>
                  ))}
                  {!items.length && <p className="rounded-xl border border-dashed border-neutral-200 px-3 py-6 text-center text-xs text-neutral-400">Nothing here</p>}
                </div>
              </section>
            );
          })}
        </div>

        {selected && (
          <aside className="space-y-4">
            <Card title={selected.name || selected.email || "Lead"} action={<Link href={page} className="text-xs text-neutral-500 hover:underline">Close</Link>}>
              <p className="text-xs text-neutral-500">{CHANNEL_LABEL[selected.channel]} · {when(selected.created_at, tz)} · {STAGE_LABEL[selected.stage]}{sweepAction(selected, cfg.chaseDays) ? " · chase due" : ""}</p>
              <dl className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-sm">
                {[["Phone", selected.phone], ["Email", selected.email], ["Address", [selected.address, selected.postcode].filter(Boolean).join(", ")], ["Surface", selected.surface], ["Sizes", selected.sizes], ["Industry", brochureLabel(selected.industry)], ["Brochure", selected.brochure_sent_at ? `Sent ${ago(selected.brochure_sent_at)}` : null], ["Photos", selected.photo_count ? String(selected.photo_count) : null]].map(([k, v]) => (
                  <div key={k} className="contents"><dt className="text-neutral-500">{k}</dt><dd className={v ? "" : "text-amber-700"}>{v || "Not given"}</dd></div>
                ))}
              </dl>
              {/* eslint-disable-next-line @next/next/no-img-element -- signed Supabase URLs expire hourly, so next/image caching doesn't fit */}
              {photoUrls.length > 0 && <div className="mt-3 grid grid-cols-4 gap-1.5">{photoUrls.map((u) => <a key={u} href={u} target="_blank" rel="noreferrer"><img src={u} alt="Customer photo" className="aspect-square w-full rounded-lg object-cover" /></a>)}</div>}
              {selected.check_error && <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">Checked with rules only: {selected.check_error}</p>}
              <div className="mt-4 flex flex-wrap gap-2">
                {selected.stage !== "ready_to_quote" && <form action={markComplete}><input type="hidden" name="token" value={token} /><input type="hidden" name="leadId" value={selected.id} /><button className={btn}>Mark ready to quote</button></form>}
                <form action={recheckLead}><input type="hidden" name="token" value={token} /><input type="hidden" name="leadId" value={selected.id} /><button className={btnQuiet}>Check again</button></form>
              </div>
            </Card>

            <Card title="What they've said">
              <p className="max-h-64 overflow-y-auto whitespace-pre-wrap text-sm text-neutral-700">{selected.message || "No message."}</p>
            </Card>

            <Card title="Fill in from a call">
              <form action={saveFacts} className="grid grid-cols-2 gap-2">
                <input type="hidden" name="token" value={token} /><input type="hidden" name="leadId" value={selected.id} />
                <input name="address" defaultValue={selected.address ?? ""} placeholder="Address" className={`${input} col-span-2`} />
                <input name="postcode" defaultValue={selected.postcode ?? ""} placeholder="Postcode" className={input} />
                <input name="photo_count" type="number" min={0} defaultValue={selected.photo_count || ""} placeholder="Photos received" className={input} />
                <input name="surface" defaultValue={selected.surface ?? ""} placeholder="Surface, e.g. acrylic bath" className={input} />
                <input name="sizes" defaultValue={selected.sizes ?? ""} placeholder="Sizes or how many" className={input} />
                <button className={`${btnQuiet} col-span-2`}>Save and check</button>
              </form>
            </Card>

            <Card title="Timeline">
              <ol className="space-y-2.5">
                {events.map((e) => (
                  <li key={e.id} className="flex gap-2.5 text-sm">
                    <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${EV_DOT[e.kind] ?? "bg-neutral-300"}`} />
                    <div className="min-w-0"><p className="text-neutral-800">{e.body || e.kind}</p><p className="text-xs text-neutral-400">{when(e.created_at, tz)}</p></div>
                  </li>
                ))}
              </ol>
            </Card>

            {selected.stage !== "lost" && (
              <Card title="Not going ahead?">
                <form action={closeLead} className="flex gap-2">
                  <input type="hidden" name="token" value={token} /><input type="hidden" name="leadId" value={selected.id} />
                  <input name="reason" placeholder="Reason, e.g. went elsewhere" className={input} />
                  <button className={btnQuiet}>Close</button>
                </form>
              </Card>
            )}
          </aside>
        )}
      </div>
    </Shell>
  );
}
