import Link from "next/link";
import { notFound } from "next/navigation";
import { clientLabel } from "@/lib/clients";
import { firstSources, leadEvents, LEAD_SOURCES, type LeadSource } from "@/lib/crm-desk";
import { bucketLeads, changeLabel } from "@/lib/crm-desk-pure";
import { displayPhone } from "@/lib/phone";
import { db } from "@/lib/supabase";
import type { Contact, Stage } from "@/lib/sms";
import { daysAgoIso, loadClient } from "../../m/[token]/data";
import { NotificationsToggle } from "../../m/[token]/notifications";
import { vapidPublicKey } from "@/lib/push";
import { Board, StagePicker, type BoardCard } from "./board";
import { Avatar, Card, Icon, Shell, SourceBadge, Stat, WhatsAppIcon, ago, btnQuiet, isRealPhone, money, waLink, when } from "./ui";

export const dynamic = "force-dynamic";

const RANGES = [7, 30, 90, 365];
const BAR: Record<LeadSource, string> = { website: "bg-sky-500", missed_call: "bg-rose-500", text: "bg-violet-500", facebook: "bg-blue-500", instagram: "bg-pink-500", booking: "bg-amber-500", customer: "bg-emerald-500", other: "bg-neutral-400" };
const STAGES_ON_BOARD: Stage[] = ["new", "quoted", "booked", "done", "paid", "lost"];
type BoardRow = Pick<Contact, "id" | "name" | "phone" | "stage" | "job_value_pence" | "last_message_preview" | "last_message_at" | "stage_changed_at"> & { created_at: string };

function greeting(tz: string) {
  const h = Number(new Date().toLocaleString("en-GB", { hour: "numeric", hour12: false, timeZone: tz }));
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

async function boardData(c: { id: string; country?: string | null }) {
  const recent = daysAgoIso(45);
  const fields = "id, name, phone, stage, job_value_pence, last_message_preview, last_message_at, stage_changed_at, created_at";
  const [open, closed] = await Promise.all([
    db().from("contacts").select(fields).eq("client_id", c.id).in("stage", ["new", "quoted", "booked", "done"]).order("stage_changed_at", { ascending: false, nullsFirst: false }).limit(300).returns<BoardRow[]>(),
    db().from("contacts").select(fields).eq("client_id", c.id).in("stage", ["paid", "lost"]).gte("stage_changed_at", recent).order("stage_changed_at", { ascending: false }).limit(100).returns<BoardRow[]>(),
  ]);
  const rows = [...(open.data ?? []), ...(closed.data ?? [])];
  const sources = await firstSources(c as Parameters<typeof firstSources>[0], rows.map((r) => r.id));
  const cols = Object.fromEntries(STAGES_ON_BOARD.map((s) => [s, [] as BoardCard[]])) as Record<Stage, BoardCard[]>;
  for (const r of rows) {
    if (!r.stage) continue;
    const src = LEAD_SOURCES.find((s) => s.key === (sources.get(r.id) ?? "other"))!;
    cols[r.stage].push({ id: r.id, name: r.name || displayPhone(r.phone), phone: isRealPhone(r.phone) ? r.phone : null, phoneLabel: displayPhone(r.phone), preview: r.last_message_preview ?? "", valuePence: r.job_value_pence, age: ago(r.stage_changed_at ?? r.last_message_at ?? r.created_at), wa: waLink(r.phone), source: src.label, sourceTone: src.tone });
  }
  return { cols, rows };
}

/** Every lead from every source: a pipeline board you can drag, or a list with quick actions. */
export default async function Leads({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ days?: string; source?: string; q?: string; open?: string; view?: string }> }) {
  const { token } = await params;
  const c = await loadClient(token);
  if (!c) notFound();
  const sp = await searchParams;
  const days = RANGES.includes(Number(sp.days)) ? Number(sp.days) : 30;
  const source = LEAD_SOURCES.some((s) => s.key === sp.source) ? (sp.source as LeadSource) : null;
  const q = (sp.q ?? "").trim().toLowerCase();
  const openOnly = sp.open === "1";
  const view = sp.view === "list" ? "list" : "board";
  const tz = c.timezone || "Europe/London";
  const since = daysAgoIso(days);
  const [both, publicKey, board] = await Promise.all([leadEvents(c, daysAgoIso(days * 2)), vapidPublicKey(), boardData(c)]);
  const all = both.filter((e) => e.at >= since);
  const prevCount = both.length - all.length;
  const rows = all.filter((e) => (!source || e.source === source) && (!openOnly || !e.stage || e.stage === "new") && (!q || [e.name, e.phone, e.email, e.detail].some((v) => (v ?? "").toLowerCase().includes(q))));
  const count = (s: LeadSource) => all.filter((e) => e.source === s).length;
  const untouched = board.cols.new.length;
  const pipeline = [...board.cols.quoted, ...board.cols.booked].reduce((n, x) => n + (x.valuePence ?? 0), 0);
  const leadContacts = new Set(all.map((e) => e.contactId).filter(Boolean));
  const won = new Set(all.filter((e) => e.contactId && ["booked", "done", "paid"].includes(e.stage ?? "")).map((e) => e.contactId));
  const winRate = leadContacts.size ? Math.round((won.size / leadContacts.size) * 100) : 0;
  const buckets = bucketLeads(all, days, tz);
  const peak = Math.max(1, ...buckets.map((b) => b.total));
  const usedSources = LEAD_SOURCES.filter((s) => count(s.key) > 0);
  const link = (o: Record<string, string | number | null>) => {
    const p = new URLSearchParams();
    const v = { days, source, q: sp.q ?? "", open: openOnly ? "1" : "", view: view === "list" ? "list" : "", ...o };
    for (const [k, x] of Object.entries(v)) if (x !== null && x !== "" && !(k === "days" && x === 30)) p.set(k, String(x));
    const s = p.toString();
    return `/crm/${token}${s ? `?${s}` : ""}`;
  };
  const toggle = (
    <div className="flex rounded-xl border border-neutral-200 bg-white p-0.5 shadow-sm">
      <Link href={link({ view: "" })} className={`flex items-center gap-1.5 rounded-[10px] px-3 py-1.5 text-sm font-medium ${view === "board" ? "bg-neutral-900 text-white" : "text-neutral-600 hover:text-neutral-900"}`}><Icon name="board" />Pipeline</Link>
      <Link href={link({ view: "list" })} className={`flex items-center gap-1.5 rounded-[10px] px-3 py-1.5 text-sm font-medium ${view === "list" ? "bg-neutral-900 text-white" : "text-neutral-600 hover:text-neutral-900"}`}><Icon name="list" />All leads</Link>
    </div>
  );

  return (
    <Shell token={token} clientId={c.id} business={clientLabel(c)} active="leads" title={`${greeting(tz)}`} subtitle={untouched ? `${untouched} new ${untouched === 1 ? "lead is" : "leads are"} waiting for a reply` : "You're all caught up"} actions={<>{toggle}<span className="max-sm:hidden"><a className={btnQuiet} href={`/crm/${token}/export?type=leads&days=${days}`}><Icon name="download" />CSV</a></span></>}>
      <div className="mb-5 [&>div]:mx-0">
        <NotificationsToggle token={token} publicKey={publicKey} compact scope={`/crm/${token}`} installHint="Add this CRM to your home screen to get notifications: Share, then Add to Home Screen." />
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat icon="leads" tone="bg-sky-50 text-sky-700" label={`Leads, last ${days} days`} value={all.length} trend={changeLabel(all.length, prevCount)} sub={`vs ${prevCount} the ${days} days before`} />
        <Stat icon="bell" tone="bg-rose-50 text-rose-700" label="Waiting for a reply" value={untouched} sub="still at New lead" />
        <Stat icon="pound" tone="bg-violet-50 text-violet-700" label="In the pipeline" value={money(pipeline) || "£0"} sub={`${board.cols.quoted.length} quoted, ${board.cols.booked.length} booked`} />
        <Stat icon="spark" tone="bg-emerald-50 text-emerald-700" label="Leads won" value={`${winRate}%`} sub={`${won.size} of ${leadContacts.size} booked or done`} />
      </div>

      <Card className="mt-4" title="Leads over time" action={
        <div className="flex gap-1">{RANGES.map((r) => <Link key={r} href={link({ days: r })} className={`rounded-lg px-2.5 py-1 text-xs font-medium ${days === r ? "bg-neutral-900 text-white" : "text-neutral-500 hover:bg-neutral-100"}`}>{r === 365 ? "1y" : `${r}d`}</Link>)}</div>
      }>
        <div className="flex h-40 items-end gap-[3px]">
          {buckets.map((b) => (
            <div key={b.key} className="group relative flex h-full flex-1 flex-col justify-end" title={`${b.label}: ${b.total}`}>
              <div className="flex w-full flex-col-reverse overflow-hidden rounded-t-[4px] bg-neutral-100 transition group-hover:opacity-80" style={{ height: `${b.total ? Math.max(6, (b.total / peak) * 100) : 3}%` }}>
                {LEAD_SOURCES.map((s) => b.bySource[s.key] ? <div key={s.key} className={BAR[s.key]} style={{ height: `${(b.bySource[s.key]! / b.total) * 100}%` }} /> : null)}
              </div>
              <span className="pointer-events-none absolute -top-6 left-1/2 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-neutral-900 px-1.5 py-0.5 text-[10px] text-white group-hover:block">{b.label}: {b.total}</span>
            </div>
          ))}
        </div>
        <div className="mt-2 flex justify-between text-[11px] text-neutral-400"><span>{buckets[0]?.label}</span><span>{buckets[buckets.length - 1]?.label}</span></div>
        <div className="mt-3 flex flex-wrap gap-2">
          {usedSources.map((s) => (
            <Link key={s.key} href={link({ source: source === s.key ? null : s.key, view: "list" })} className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition ${source === s.key ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-200 text-neutral-700 hover:border-neutral-400"}`}>
              <span className={`h-2 w-2 rounded-full ${BAR[s.key]}`} />{s.label}<span className="opacity-60">{count(s.key)}</span>
            </Link>
          ))}
          {!usedSources.length && <span className="text-xs text-neutral-500">No leads in this period yet.</span>}
        </div>
      </Card>

      {view === "board" ? (
        <div className="mt-5">
          <div className="mb-3 flex items-center gap-2"><h2 className="text-sm font-semibold text-neutral-800">Pipeline</h2><span className="text-xs text-neutral-500 max-sm:hidden">Drag a customer to move them. Job done sends a review request.</span></div>
          <Board token={token} initial={board.cols} />
        </div>
      ) : (
        <div className="mt-5">
          <form className="flex flex-wrap items-center gap-2" action={`/crm/${token}`}>
            <input type="hidden" name="view" value="list" />
            {days !== 30 && <input type="hidden" name="days" value={days} />}
            {source && <input type="hidden" name="source" value={source} />}
            <div className="relative w-full max-w-sm">
              <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
              <input name="q" defaultValue={sp.q ?? ""} placeholder="Search name, phone, email or message" className="w-full rounded-xl border border-neutral-200 bg-white py-2 pl-9 pr-3 text-sm shadow-sm outline-none focus:border-neutral-400 focus:ring-4 focus:ring-neutral-100" />
            </div>
            <label className="flex items-center gap-2 rounded-xl border border-neutral-200 bg-white px-3 py-2 text-sm text-neutral-700 shadow-sm"><input type="checkbox" name="open" value="1" defaultChecked={openOnly} className="accent-neutral-900" /> Waiting for a reply</label>
            <button className={btnQuiet}>Apply</button>
            {(q || openOnly || source) && <Link href={link({ q: "", open: "", source: null })} className="text-sm text-neutral-500 hover:text-neutral-900">Clear</Link>}
          </form>

          <div className="mt-3 overflow-hidden rounded-2xl border border-neutral-200/80 bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
            <ul className="divide-y divide-neutral-100">
              {rows.map((e) => {
                const wa = waLink(e.phone);
                const name = e.name || (e.phone ? displayPhone(e.phone) : "Unknown");
                return (
                  <li key={e.key} className="flex items-start gap-3 px-4 py-3.5 transition hover:bg-neutral-50/70">
                    <Avatar name={e.name} seed={e.contactId ?? e.key} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        {e.contactId ? <Link href={`/crm/${token}/c/${e.contactId}`} className="font-semibold hover:underline">{name}</Link> : <span className="font-semibold">{name}</span>}
                        <SourceBadge source={e.source} />
                        {e.valuePence != null && <span className="rounded-md bg-emerald-50 px-1.5 py-0.5 text-xs font-semibold text-emerald-700">{money(e.valuePence)}</span>}
                        <span className="text-xs text-neutral-400" title={when(e.at, tz)}>{ago(e.at)}</span>
                      </div>
                      <p className="mt-0.5 text-xs text-neutral-500">{[e.phone && displayPhone(e.phone), e.email].filter(Boolean).join(" · ")}</p>
                      {e.detail && <p className="mt-1 line-clamp-2 text-sm text-neutral-700">{e.detail}</p>}
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-2 sm:flex-row sm:items-center">
                      {e.contactId && <StagePicker token={token} contactId={e.contactId} stage={e.stage} />}
                      <div className="flex items-center gap-1">
                        {isRealPhone(e.phone) && <a href={`tel:${e.phone}`} aria-label={`Call ${name}`} className="rounded-lg p-2 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900"><Icon name="phone" /></a>}
                        {e.contactId && <Link href={`/m/${token}/c/${e.contactId}`} aria-label={`Text ${name}`} className="rounded-lg p-2 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900"><Icon name="text" /></Link>}
                        {wa && <a href={wa} target="_blank" rel="noopener" aria-label={`WhatsApp ${name}`} className="rounded-lg p-2 text-[#128c4b] hover:bg-emerald-50"><WhatsAppIcon /></a>}
                      </div>
                    </div>
                  </li>
                );
              })}
              {!rows.length && <li className="px-4 py-14 text-center text-sm text-neutral-500">No leads match. Website forms, missed calls, texts, Facebook, Instagram and online bookings all land here.</li>}
            </ul>
          </div>
        </div>
      )}
    </Shell>
  );
}
