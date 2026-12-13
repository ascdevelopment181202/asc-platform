import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/supabase";
import { env, ASSETS_BUCKET } from "@/lib/env";
import { clientLabel } from "@/lib/clients";
import { docLink, type Doc } from "@/lib/crm";
import { CHANNEL_LABEL, DETAIL_LABEL, FOLLOW_UP_DAYS, LOST_REASONS, leadFlowConfig, STAGE_LABEL, type Lead, type LeadStage } from "@/lib/lead-flow";
import { loadClient } from "../../../m/[token]/data";
import { Flash, Shell, ago, when } from "../ui";
import { bookLead, closeLead, invoiceLead, markComplete, recheckLead, redraftQuote, saveFacts } from "./actions";
import { FlowNav, STAGE_TONE, Wash, glass, glassSoft, pill, pounds } from "./ui";

export const dynamic = "force-dynamic";

type Ev = { id: string; kind: string; body: string | null; created_at: string };

const COLUMNS: { stage: LeadStage; hint: string }[] = [
  { stage: "new", hint: "Being checked" },
  { stage: "needs_info", hint: "Asked for what's missing" },
  { stage: "ready_to_quote", hint: "Draft quote waiting for Monday" },
  { stage: "quoted", hint: "Follow-ups to day 30" },
  { stage: "won", hint: "Pick a day and technician" },
  { stage: "booked", hint: "Job sheet with the technician" },
  { stage: "done", hint: "Check and invoice" },
];

const EV_DOT: Record<string, string> = {
  created: "bg-sky-500", inbound: "bg-sky-500", brochure: "bg-violet-500", asked: "bg-amber-500", chase: "bg-amber-500", quote: "bg-violet-600",
  checked: "bg-slate-400", stage: "bg-emerald-500", handoff: "bg-rose-500", alert: "bg-[#25d366]", note: "bg-slate-400", error: "bg-rose-500",
};

const input = "w-full rounded-xl border border-white/80 bg-white/80 px-3 py-2 text-sm shadow-sm outline-none focus:ring-4 focus:ring-sky-100";
const btn = "inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-3.5 py-2 text-sm font-semibold text-white shadow transition hover:bg-slate-700";
const btnQuiet = "inline-flex items-center justify-center gap-2 rounded-xl border border-white/80 bg-white/70 px-3.5 py-2 text-sm font-semibold text-slate-800 shadow-sm transition hover:bg-white";

function windows() {
  const now = Date.now();
  const iso = (days: number) => new Date(now - days * 86400_000).toISOString();
  const tomorrow = new Date(now + 86400_000).toISOString().slice(0, 10);
  return { board: iso(90), week: iso(7), month: iso(30), tomorrow };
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
        <Wash>
          <FlowNav token={token} active="board" />
          <div className={`${glass} max-w-2xl p-8`}>
            <p className="text-3xl">⚡</p>
            <h2 className="mt-2 text-xl font-bold">Almost ready</h2>
            <p className="mt-1 text-sm text-slate-600">Add your prices, brochures and team, and ASC will switch the lead flow on. Every enquiry then gets checked, quoted, chased and booked from here.</p>
            <Link href={`${page}/setup`} className={`${btn} mt-4`}>Start setup</Link>
          </div>
        </Wash>
      </Shell>
    );
  }

  const w = windows();
  const [{ data: rows }, { data: lostRows }] = await Promise.all([
    db().from("leads").select("*").eq("client_id", c.id).neq("stage", "lost").gte("created_at", w.board).order("created_at", { ascending: false }).limit(400).returns<Lead[]>(),
    db().from("leads").select("id, name, lost_reason, stage_changed_at").eq("client_id", c.id).eq("stage", "lost").gte("stage_changed_at", w.month).order("stage_changed_at", { ascending: false }).limit(50).returns<Pick<Lead, "id" | "name" | "lost_reason" | "stage_changed_at">[]>(),
  ]);
  const leads = (rows ?? []).filter((l) => !(l.stage === "done" && l.invoiced_at && l.invoiced_at < w.week));
  const docIds = leads.map((l) => l.quote_doc_id).filter((x): x is string => !!x);
  const { data: docs } = docIds.length ? await db().from("documents").select("id, subtotal_pence, total_pence, public_token, status, items").in("id", docIds).returns<Pick<Doc, "id" | "subtotal_pence" | "total_pence" | "public_token" | "status" | "items">[]>() : { data: [] };
  const docOf = (l: Lead) => (docs ?? []).find((d) => d.id === l.quote_doc_id);
  const count = (st: LeadStage) => leads.filter((l) => l.stage === st).length;
  const wonValue = leads.filter((l) => ["won", "booked", "done"].includes(l.stage)).reduce((n, l) => n + (docOf(l)?.subtotal_pence ?? 0), 0);

  const selected = sp.lead ? leads.find((l) => l.id === sp.lead) ?? (await db().from("leads").select("*").eq("id", sp.lead).eq("client_id", c.id).maybeSingle<Lead>()).data : null;
  let events: Ev[] = [];
  let photoUrls: { url: string; label: string }[] = [];
  if (selected) {
    const { data: ev } = await db().from("lead_events").select("id, kind, body, created_at").eq("lead_id", selected.id).order("created_at", { ascending: false }).limit(80).returns<Ev[]>();
    events = ev ?? [];
    const paths = [...selected.photos.map((p) => ({ path: p, label: "Customer" })), ...(selected.job_photos ?? []).map((p) => ({ path: p.path, label: p.kind === "before" ? "Before" : "After" })), ...(selected.signature_path ? [{ path: selected.signature_path, label: "Signature" }] : [])].slice(0, 12);
    if (paths.length) {
      const { data: signed } = await db().storage.from(ASSETS_BUCKET).createSignedUrls(paths.map((p) => p.path), 3600);
      photoUrls = paths.map((p) => ({ url: signed?.find((x) => x.path === p.path)?.signedUrl ?? "", label: p.label })).filter((p) => p.url);
    }
  }
  const selDoc = selected ? docOf(selected) : undefined;
  const brochureLabel = (key: string | null) => cfg.brochures.find((b) => b.key === key)?.label ?? null;
  const hidden = (l: Lead) => <><input type="hidden" name="token" value={token} /><input type="hidden" name="leadId" value={l.id} /></>;

  const footOf = (l: Lead) => {
    if (l.stage === "needs_info") return l.handed_off_at ? `With ${cfg.officeName} to call` : cfg.chaseDays[l.chase_count] !== undefined ? `Chase ${l.chase_count + 1} on day ${cfg.chaseDays[l.chase_count]}` : `${cfg.officeName} gets a call task next`;
    if (l.stage === "ready_to_quote") return l.quote_doc_id ? "Draft ready for Monday" : "No draft yet: add prices";
    if (l.stage === "booked") return l.tech_name ? `With ${l.tech_name}` : "Booked";
    if (l.stage === "done") return l.invoiced_at ? "Invoiced, review asked" : `${cfg.officeName === "the office" ? "To" : `${cfg.officeName} to`} invoice`;
    if (l.stage === "won") return "Ready to book";
    return null;
  };

  return (
    <Shell token={token} clientId={c.id} business={clientLabel(c)} active="flow" title="Lead flow" subtitle="Every enquiry, checked, quoted, chased and booked in one place.">
      <Wash>
        <FlowNav token={token} active="board" counts={{ approve: leads.filter((l) => l.stage === "ready_to_quote" && l.quote_doc_id).length }} />
        <Flash ok={sp.ok} err={sp.err} />

        <section className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-5">
          {[
            ["New this week", leads.filter((l) => l.created_at >= w.week).length, "text-slate-900"],
            ["Waiting on customer", count("needs_info"), "text-amber-600"],
            ["Quotes out", count("quoted"), "text-violet-600"],
            ["To book", count("won"), "text-orange-600"],
            ["Won value", pounds(wonValue) || "£0", "text-emerald-600"],
          ].map(([label, value, tone]) => (
            <div key={String(label)} className={`${glass} p-4`}>
              <p className="text-xs font-medium text-slate-500">{label}</p>
              <p className={`mt-1 text-[28px] font-bold leading-none tracking-tight ${tone}`}>{value}</p>
            </div>
          ))}
        </section>

        <div>
          <div className="overflow-x-auto pb-3">
            <div className="grid min-w-[1120px] grid-cols-7 gap-3">
              {COLUMNS.map((col) => {
                const items = leads.filter((l) => l.stage === col.stage);
                return (
                  <section key={col.stage} className="min-w-0">
                    <div className="mb-2 flex items-center gap-2 px-1">
                      <span className={`h-2.5 w-2.5 rounded-full ${STAGE_TONE[col.stage].dot}`} />
                      <h2 className="text-sm font-bold text-slate-800">{STAGE_LABEL[col.stage]}</h2>
                      <span className="ml-auto rounded-full bg-white/70 px-2 text-xs font-semibold text-slate-500">{items.length}</span>
                    </div>
                    <p className="mb-2 px-1 text-[11px] text-slate-500">{col.hint}</p>
                    <div className="space-y-2">
                      {items.map((l) => {
                        const d = docOf(l);
                        return (
                          <Link key={l.id} href={`${page}?lead=${l.id}`} className={`${glassSoft} block p-3 text-sm transition hover:-translate-y-0.5 hover:bg-white/80 hover:shadow-lg ${selected?.id === l.id ? "ring-2 ring-slate-900" : ""}`}>
                            <div className="flex items-start gap-2">
                              <p className="min-w-0 flex-1 truncate font-semibold">{l.name || l.email || l.phone || "Unknown"}</p>
                              {d && !["new", "needs_info"].includes(l.stage) ? <span className="shrink-0 text-xs font-bold">{pounds(d.subtotal_pence)}</span> : <span className="shrink-0 text-[11px] text-slate-400">{ago(l.created_at)}</span>}
                            </div>
                            <p className="mt-0.5 line-clamp-2 text-xs text-slate-600">{l.summary || l.message?.replace(/^\[[^\]]+\]\s*/, "").slice(0, 110) || "No message"}</p>
                            <div className="mt-2 flex flex-wrap gap-1">
                              <span className={`${pill} bg-slate-900/5 text-slate-700`}>{CHANNEL_LABEL[l.channel]}</span>
                              {brochureLabel(l.industry) && <span className={`${pill} bg-violet-100/80 text-violet-700`}>{brochureLabel(l.industry)}</span>}
                              {l.stage === "needs_info" && l.missing.map((m) => <span key={m} className={`${pill} bg-amber-100/80 text-amber-800`}>No {DETAIL_LABEL[m].toLowerCase()}</span>)}
                              {l.photo_count > 0 && <span className={`${pill} bg-emerald-100/80 text-emerald-700`}>📷 {l.photo_count}</span>}
                            </div>
                            {l.stage === "quoted" && (
                              <div className="mt-2 flex items-center gap-1 text-[10px] font-bold text-slate-400">
                                {FOLLOW_UP_DAYS.map((day, i) => <span key={day} className={`rounded-md px-1.5 py-0.5 ${i < l.followup_count ? "bg-emerald-100 text-emerald-700" : "bg-white/70"}`}>{day}</span>)}
                              </div>
                            )}
                            {footOf(l) && <p className="mt-2 text-[11px] font-medium text-slate-500">{footOf(l)}</p>}
                          </Link>
                        );
                      })}
                      {!items.length && <p className="rounded-2xl border border-dashed border-white/80 bg-white/30 px-3 py-6 text-center text-xs text-slate-400">Nothing here</p>}
                    </div>
                  </section>
                );
              })}
            </div>
            {!!lostRows?.length && (
              <p className="mt-4 px-1 text-xs text-slate-500">Lost in the last 30 days: {lostRows.map((l) => `${l.name ?? "Unknown"} (${l.lost_reason ?? "no reason"})`).join(" · ")}</p>
            )}
          </div>

          {selected && <Link href={page} aria-label="Close" className="fixed inset-0 z-30 bg-slate-900/15" />}
          {selected && (
            <aside className="fixed inset-y-0 right-0 z-40 w-full max-w-[480px] space-y-4 overflow-y-auto border-l border-white/60 bg-gradient-to-b from-white/70 to-sky-50/70 p-4 shadow-2xl backdrop-blur-2xl sm:p-5">
              <section className={`${glass} p-5`}>
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <span className={`${pill} ${STAGE_TONE[selected.stage]?.chip}`}>{STAGE_LABEL[selected.stage]}</span>
                    <h2 className="mt-2 truncate text-xl font-bold tracking-tight">{selected.name || selected.email || "Lead"}</h2>
                    <p className="text-xs text-slate-500">{CHANNEL_LABEL[selected.channel]} · {when(selected.created_at, tz)}{selected.summary ? ` · ${selected.summary}` : ""}</p>
                  </div>
                  <Link href={page} className="text-xs font-semibold text-slate-500 hover:underline">Close</Link>
                </div>

                <div className="mt-4 rounded-2xl bg-white/60 p-3">
                  <p className="text-xs font-bold text-violet-700">✦ Claude&apos;s check</p>
                  <div className="mt-2 grid grid-cols-2 gap-1.5">
                    {(["address", "photos", "sizes", "surface"] as const).map((d) => {
                      const missing = selected.missing.includes(d);
                      const value = d === "address" ? [selected.address, selected.postcode].filter(Boolean).join(", ") : d === "photos" ? (selected.photo_count ? `${selected.photo_count}` : "") : d === "sizes" ? selected.sizes : selected.surface;
                      return (
                        <div key={d} className={`rounded-xl px-2.5 py-1.5 text-xs ${missing ? "bg-amber-50 text-amber-800 ring-1 ring-amber-200" : "bg-emerald-50 text-emerald-800"}`}>
                          <b>{missing ? "✗" : "✓"} {DETAIL_LABEL[d]}</b>
                          {value ? <span className="block truncate text-[11px] opacity-80">{value}</span> : null}
                        </div>
                      );
                    })}
                  </div>
                  <p className="mt-2 text-[11px] text-slate-500">Brochure: {brochureLabel(selected.industry) ?? "none matched"}{selected.brochure_sent_at ? `, sent ${ago(selected.brochure_sent_at)}` : ""}{selected.check_error ? ` · Rules only: ${selected.check_error}` : ""}</p>
                </div>

                {photoUrls.length > 0 && (
                  <div className="mt-3 grid grid-cols-4 gap-1.5">
                    {photoUrls.map((p) => (
                      <a key={p.url} href={p.url} target="_blank" rel="noreferrer" className="relative block aspect-square overflow-hidden rounded-xl bg-white">
                        {/* eslint-disable-next-line @next/next/no-img-element -- signed storage URLs expire hourly */}
                        <img src={p.url} alt={`${p.label} photo`} className={`h-full w-full ${p.label === "Signature" ? "object-contain p-1" : "object-cover"}`} />
                        <span className="absolute bottom-0.5 left-0.5 rounded bg-black/60 px-1 text-[9px] font-semibold text-white">{p.label}</span>
                      </a>
                    ))}
                  </div>
                )}

                {selDoc && (
                  <div className="mt-4 rounded-2xl bg-white/60 p-3">
                    <div className="flex items-center gap-2"><p className="text-xs font-bold text-slate-700">{selDoc.status === "draft" ? "Draft quote" : "Quote"}</p><a href={docLink(selDoc, env.appUrl)} target="_blank" rel="noreferrer" className="ml-auto text-[11px] font-semibold text-sky-700 hover:underline">Open</a></div>
                    {selDoc.items.map((i, n) => <div key={n} className="mt-1 flex gap-2 text-xs"><span className="flex-1">{i.description}</span><span className="text-slate-500">× {i.quantity}</span><b>{pounds(i.quantity * i.unitPence)}</b></div>)}
                    <div className="mt-2 flex border-t border-slate-200/70 pt-1.5 text-sm font-bold"><span className="flex-1">Total</span>{pounds(selDoc.subtotal_pence)} + VAT</div>
                  </div>
                )}

                <div className="mt-4 flex flex-wrap gap-2">
                  {["new", "needs_info"].includes(selected.stage) && <form action={markComplete}>{hidden(selected)}<button className={btn}>Mark ready to quote</button></form>}
                  {["new", "needs_info", "ready_to_quote"].includes(selected.stage) && <form action={recheckLead}>{hidden(selected)}<button className={btnQuiet}>Check again</button></form>}
                  {selected.stage === "ready_to_quote" && <form action={redraftQuote}>{hidden(selected)}<button className={btnQuiet}>{selected.quote_doc_id ? "Redraft quote" : "Draft quote"}</button></form>}
                  {selected.stage === "ready_to_quote" && selected.quote_doc_id && <Link href={`${page}/approve`} className={btn}>Approve on Monday screen</Link>}
                  {selected.stage === "done" && !selected.invoiced_at && <form action={invoiceLead}>{hidden(selected)}<button className={btn}>Send invoice and ask for a review</button></form>}
                </div>

                {["won", "booked"].includes(selected.stage) && (
                  <form action={bookLead} className="mt-4 grid grid-cols-2 gap-2 rounded-2xl bg-white/60 p-3">
                    {hidden(selected)}
                    <p className="col-span-2 text-xs font-bold text-slate-700">{selected.stage === "booked" ? "Rebook" : "Book it in"}</p>
                    <input type="date" name="date" defaultValue={w.tomorrow} className={input} aria-label="Date" required />
                    <input type="time" name="time" defaultValue="08:00" className={input} aria-label="Time" required />
                    <select name="tech" className={`${input} col-span-2`} aria-label="Technician" required>
                      {cfg.technicians.length ? cfg.technicians.map((t) => <option key={t.name}>{t.name}</option>) : <option value="Technician">Technician (add names in settings)</option>}
                    </select>
                    <button className={`${btn} col-span-2`}>{selected.stage === "booked" ? "Rebook" : "Book and send the job sheet"}</button>
                  </form>
                )}
                {selected.job_token && selected.stage === "booked" && <p className="mt-2 break-all text-[11px] text-slate-500">Job sheet link: {env.appUrl}/j/{selected.job_token}</p>}
                {selected.job_issues && <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">Issue from site: {selected.job_issues}</p>}
              </section>

              {["new", "needs_info", "ready_to_quote"].includes(selected.stage) && (
                <section className={`${glass} p-5`}>
                  <h3 className="mb-2 text-sm font-bold">Fill in from a call</h3>
                  <form action={saveFacts} className="grid grid-cols-2 gap-2">
                    {hidden(selected)}
                    <input name="address" defaultValue={selected.address ?? ""} placeholder="Address" className={`${input} col-span-2`} />
                    <input name="postcode" defaultValue={selected.postcode ?? ""} placeholder="Postcode" className={input} />
                    <input name="photo_count" type="number" min={0} defaultValue={selected.photo_count || ""} placeholder="Photos received" className={input} />
                    <input name="surface" defaultValue={selected.surface ?? ""} placeholder="Surface" className={input} />
                    <input name="sizes" defaultValue={selected.sizes ?? ""} placeholder="Sizes or how many" className={input} />
                    <button className={`${btnQuiet} col-span-2`}>Save and check</button>
                  </form>
                </section>
              )}

              <section className={`${glass} p-5`}>
                <h3 className="mb-2 text-sm font-bold">What they&apos;ve said</h3>
                <p className="max-h-56 overflow-y-auto whitespace-pre-wrap text-sm text-slate-700">{selected.message || "No message."}</p>
              </section>

              <section className={`${glass} p-5`}>
                <h3 className="mb-3 text-sm font-bold">Timeline</h3>
                <ol className="space-y-2.5">
                  {events.map((e) => (
                    <li key={e.id} className="flex gap-2.5 text-sm">
                      <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${EV_DOT[e.kind] ?? "bg-slate-300"}`} />
                      <div className="min-w-0"><p className="text-slate-800">{e.body || e.kind}</p><p className="text-[11px] text-slate-400">{when(e.created_at, tz)}</p></div>
                    </li>
                  ))}
                </ol>
              </section>

              {!["lost", "done"].includes(selected.stage) && (
                <section className={`${glass} p-5`}>
                  <h3 className="mb-2 text-sm font-bold">Not going ahead?</h3>
                  <form action={closeLead} className="flex gap-2">
                    {hidden(selected)}
                    <select name="reason" className={input} aria-label="Reason">{LOST_REASONS.slice(1).map((r) => <option key={r}>{r}</option>)}</select>
                    <button className={btnQuiet}>Close</button>
                  </form>
                </section>
              )}
            </aside>
          )}
        </div>
      </Wash>
    </Shell>
  );
}
