import Link from "next/link";
import { notFound } from "next/navigation";
import { clientLabel } from "@/lib/clients";
import { leadEvents, LEAD_SOURCES, type LeadSource } from "@/lib/crm-desk";
import { daysAgoIso, loadClient } from "../../m/[token]/data";
import { NotificationsToggle } from "../../m/[token]/notifications";
import { vapidPublicKey } from "@/lib/push";
import { Shell, SourceBadge, StageBadge, Stat, btnQuiet, input, money, select, when } from "./ui";

export const dynamic = "force-dynamic";

const RANGES = [7, 30, 90, 365];

/** Every lead from every source in one list: website forms, missed calls, new texts and online bookings. */
export default async function Leads({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ days?: string; source?: string; q?: string; open?: string }> }) {
  const { token } = await params;
  const c = await loadClient(token);
  if (!c) notFound();
  const sp = await searchParams;
  const days = RANGES.includes(Number(sp.days)) ? Number(sp.days) : 30;
  const source = LEAD_SOURCES.some((s) => s.key === sp.source) ? (sp.source as LeadSource) : null;
  const q = (sp.q ?? "").trim().toLowerCase();
  const openOnly = sp.open === "1";
  const tz = c.timezone || "Europe/London";
  const since = daysAgoIso(days);
  const [all, publicKey] = await Promise.all([leadEvents(c, since), vapidPublicKey()]);
  const rows = all.filter((e) => (!source || e.source === source) && (!openOnly || !e.stage || e.stage === "new") && (!q || [e.name, e.phone, e.email, e.detail].some((v) => (v ?? "").toLowerCase().includes(q))));
  const count = (s: LeadSource) => all.filter((e) => e.source === s).length;
  const untouched = all.filter((e) => !e.stage || e.stage === "new").length;
  const link = (o: Record<string, string | number | null>) => {
    const p = new URLSearchParams();
    const v = { days, source, q: sp.q ?? "", open: openOnly ? "1" : "", ...o };
    for (const [k, x] of Object.entries(v)) if (x !== null && x !== "" && !(k === "days" && x === 30)) p.set(k, String(x));
    const s = p.toString();
    return `/crm/${token}${s ? `?${s}` : ""}`;
  };

  return (
    <Shell token={token} business={clientLabel(c)} active="leads" title="Leads" actions={<a className={btnQuiet} href={`/crm/${token}/export?type=leads&days=${days}`}>Export CSV</a>}>
      <div className="-mx-4 mb-4 sm:mx-0 [&>div]:sm:mx-0">
        <NotificationsToggle token={token} publicKey={publicKey} compact scope={`/crm/${token}`} installHint="Add this CRM to your home screen to get notifications: Share, then Add to Home Screen." />
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label={`Leads, last ${days} days`} value={all.length} sub={`${untouched} not yet quoted or booked`} />
        {(["website", "missed_call", "text", "facebook", "instagram", "booking"] as LeadSource[]).map((s) => (
          <Link key={s} href={link({ source: source === s ? null : s })} className={`rounded-2xl border bg-white p-4 ${source === s ? "border-neutral-900" : "border-neutral-200 hover:border-neutral-400"}`}>
            <p className="text-xs font-medium text-neutral-500">{LEAD_SOURCES.find((x) => x.key === s)!.label}</p>
            <p className="mt-1 text-2xl font-semibold tracking-tight">{count(s)}</p>
          </Link>
        ))}
      </div>

      <form className="mt-5 flex flex-wrap items-center gap-2" action={`/crm/${token}`}>
        <input name="q" defaultValue={sp.q ?? ""} placeholder="Search name, phone, email or message" className={`${input} max-w-xs`} />
        <select name="days" defaultValue={String(days)} className={`${select}`}>
          {RANGES.map((r) => <option key={r} value={r}>Last {r} days</option>)}
        </select>
        <select name="source" defaultValue={source ?? ""} className={`${select}`}>
          <option value="">All sources</option>
          {LEAD_SOURCES.filter((s) => !["customer", "other"].includes(s.key)).map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
        </select>
        <label className="flex items-center gap-2 text-sm text-neutral-700"><input type="checkbox" name="open" value="1" defaultChecked={openOnly} /> Only leads not yet quoted or booked</label>
        <button className={btnQuiet}>Filter</button>
      </form>

      <div className="mt-4 overflow-hidden rounded-2xl border border-neutral-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-neutral-200 bg-neutral-50 text-xs uppercase tracking-wide text-neutral-500">
            <tr><th className="px-4 py-3 font-medium">When</th><th className="px-4 py-3 font-medium">Source</th><th className="px-4 py-3 font-medium">Customer</th><th className="px-4 py-3 font-medium max-lg:hidden">What they said</th><th className="px-4 py-3 font-medium">Stage</th><th className="px-4 py-3 text-right font-medium max-md:hidden">Value</th></tr>
          </thead>
          <tbody className="divide-y divide-neutral-100">
            {rows.map((e) => (
              <tr key={e.key} className="align-top hover:bg-neutral-50">
                <td className="whitespace-nowrap px-4 py-3 text-neutral-500">{when(e.at, tz)}</td>
                <td className="px-4 py-3"><SourceBadge source={e.source} /></td>
                <td className="px-4 py-3">
                  {e.contactId ? <Link href={`/crm/${token}/c/${e.contactId}`} className="font-medium hover:underline">{e.name || e.phone || "Unknown"}</Link> : <span className="font-medium">{e.name || e.phone || "Unknown"}</span>}
                  <div className="text-xs text-neutral-500">{[e.phone, e.email].filter(Boolean).join(" · ")}</div>
                  <div className="mt-1 text-xs text-neutral-600 lg:hidden">{e.detail}</div>
                </td>
                <td className="max-w-md px-4 py-3 text-neutral-700 max-lg:hidden">{e.detail}</td>
                <td className="px-4 py-3"><StageBadge stage={e.stage} /></td>
                <td className="px-4 py-3 text-right max-md:hidden">{money(e.valuePence)}</td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={6} className="px-4 py-10 text-center text-neutral-500">No leads match. Website forms, missed calls, new texts and online bookings all land here.</td></tr>}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-neutral-500">WhatsApp chats started from the website go straight to the business WhatsApp, so they don&apos;t show here.</p>
    </Shell>
  );
}
