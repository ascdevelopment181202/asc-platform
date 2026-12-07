import { notFound } from "next/navigation";
import { clientLabel } from "@/lib/clients";
import { firstSources, LEAD_SOURCES, monthlyReport, type LeadSource } from "@/lib/crm-desk";
import { db } from "@/lib/supabase";
import { loadClient } from "../../../m/[token]/data";
import { Card, Shell, Stat, money } from "../ui";

export const dynamic = "force-dynamic";

const BAR: Record<LeadSource, string> = { website: "bg-sky-500", missed_call: "bg-rose-500", text: "bg-violet-500", facebook: "bg-blue-500", instagram: "bg-pink-500", booking: "bg-amber-500", customer: "bg-emerald-500", other: "bg-neutral-400" };
const monthName = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString("en-GB", { month: "short", year: "2-digit" });

/** Where leads come from, how many become work, money quoted and paid, and missed calls caught. Last 6 months. */
export default async function Reports({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const c = await loadClient(token);
  if (!c) notFound();
  const rows = await monthlyReport(c, 6);
  const { data: won } = await db().from("contacts").select("id").eq("client_id", c.id).in("stage", ["booked", "done", "paid"]).limit(1000).returns<{ id: string }[]>();
  const wonSources = await firstSources(c, (won ?? []).map((w) => w.id));
  const total = rows.reduce((n, r) => n + r.leads, 0);
  const sum = (k: keyof Omit<(typeof rows)[number], "month" | "bySource">) => rows.reduce((n, r) => n + (r[k] as number), 0);
  const peak = Math.max(1, ...rows.map((r) => r.leads));
  const sources = LEAD_SOURCES.filter((s) => s.key !== "customer" && s.key !== "other");
  const cur = rows[rows.length - 1];
  const prev = rows[rows.length - 2];

  return (
    <Shell token={token} clientId={c.id} business={clientLabel(c)} active="reports" title="Reports">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Leads this month" value={cur?.leads ?? 0} sub={prev ? `${prev.leads} last month` : undefined} />
        <Stat label="Booked or done, 6 months" value={sum("won")} sub={total ? `${Math.round((sum("won") / total) * 100)}% of leads` : undefined} />
        <Stat label="Quoted, 6 months" value={money(sum("quotedPence")) || "£0"} sub={`${money(sum("paidPence")) || "£0"} paid`} />
        <Stat label="Missed calls texted back" value={`${sum("textedBack")} of ${sum("missed")}`} sub={`${sum("reviews")} new Google reviews`} />
      </div>

      <Card title="Leads by month and source" className="mt-5">
        <div className="flex h-56 items-end gap-3">
          {rows.map((r) => (
            <div key={r.month} className="flex flex-1 flex-col items-center gap-1">
              <span className="text-xs font-medium">{r.leads}</span>
              <div className="flex w-full max-w-16 flex-col-reverse overflow-hidden rounded-md bg-neutral-100" style={{ height: `${Math.max(4, (r.leads / peak) * 180)}px` }}>
                {sources.map((s) => r.bySource[s.key] ? <div key={s.key} className={BAR[s.key]} style={{ height: `${(r.bySource[s.key] / r.leads) * 100}%` }} title={`${s.label}: ${r.bySource[s.key]}`} /> : null)}
              </div>
              <span className="text-xs text-neutral-500">{monthName(r.month)}</span>
            </div>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap gap-3 text-xs text-neutral-600">{sources.map((s) => <span key={s.key} className="flex items-center gap-1.5"><span className={`h-2.5 w-2.5 rounded-sm ${BAR[s.key]}`} />{s.label}</span>)}</div>
      </Card>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Card title="Which sources bring work">
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-neutral-500"><tr><th className="py-2 font-medium">Source</th><th className="py-2 text-right font-medium">Leads, 6 months</th><th className="py-2 text-right font-medium">Customers won, all time</th></tr></thead>
            <tbody className="divide-y divide-neutral-100">
              {LEAD_SOURCES.map((s) => {
                const leads = rows.reduce((n, r) => n + r.bySource[s.key], 0);
                const w = [...wonSources.values()].filter((x) => x === s.key).length;
                return leads || w ? <tr key={s.key}><td className="py-2">{s.label}</td><td className="py-2 text-right">{leads}</td><td className="py-2 text-right">{w}</td></tr> : null;
              })}
            </tbody>
          </table>
        </Card>
        <Card title="Month by month">
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-neutral-500"><tr><th className="py-2 font-medium">Month</th><th className="py-2 text-right font-medium">Leads</th><th className="py-2 text-right font-medium">Won</th><th className="py-2 text-right font-medium">Quoted</th><th className="py-2 text-right font-medium">Paid</th><th className="py-2 text-right font-medium">Reviews</th></tr></thead>
            <tbody className="divide-y divide-neutral-100">
              {[...rows].reverse().map((r) => <tr key={r.month}><td className="py-2">{monthName(r.month)}</td><td className="py-2 text-right">{r.leads}</td><td className="py-2 text-right">{r.won}</td><td className="py-2 text-right">{money(r.quotedPence)}</td><td className="py-2 text-right">{money(r.paidPence)}</td><td className="py-2 text-right">{r.reviews}</td></tr>)}
            </tbody>
          </table>
        </Card>
      </div>
      <p className="mt-3 text-xs text-neutral-500">A customer who gets in touch more than once in a month counts as one lead. &ldquo;Won&rdquo; means they are now Booked, Job done or Paid.</p>
    </Shell>
  );
}
