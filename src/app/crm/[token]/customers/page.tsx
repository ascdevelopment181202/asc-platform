import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/supabase";
import { clientLabel } from "@/lib/clients";
import { STAGES } from "@/lib/crm";
import { firstSources } from "@/lib/crm-desk";
import type { Contact, Stage } from "@/lib/sms";
import { loadClient } from "../../../m/[token]/data";
import { Shell, SourceBadge, StageBadge, btn, btnQuiet, input, money, when } from "../ui";

export const dynamic = "force-dynamic";

type Row = Pick<Contact, "id" | "name" | "phone" | "email" | "stage" | "job_value_pence" | "tags" | "last_message_at" | "last_message_preview"> & { created_at: string };

export default async function Customers({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ q?: string; stage?: string; page?: string }> }) {
  const { token } = await params;
  const c = await loadClient(token);
  if (!c) notFound();
  const sp = await searchParams;
  const tz = c.timezone || "Europe/London";
  const stage = STAGES.some((s) => s.key === sp.stage) ? (sp.stage as Stage) : null;
  const page = Math.max(1, Number(sp.page) || 1);
  const per = 50;
  let query = db().from("contacts").select("id, name, phone, email, stage, job_value_pence, tags, last_message_at, last_message_preview, created_at", { count: "exact" }).eq("client_id", c.id);
  if (stage) query = query.eq("stage", stage);
  const q = (sp.q ?? "").trim().replace(/[,()%]/g, " ");
  if (q) query = query.or(`name.ilike.%${q}%,phone.ilike.%${q.replace(/\s+/g, "")}%,email.ilike.%${q}%`);
  const { data, count } = await query.order("last_message_at", { ascending: false, nullsFirst: false }).order("created_at", { ascending: false }).range((page - 1) * per, page * per - 1).returns<Row[]>();
  const rows = data ?? [];
  const sources = await firstSources(c, rows.map((r) => r.id));
  const { data: totals } = await db().from("contacts").select("stage").eq("client_id", c.id).returns<{ stage: Stage | null }[]>();
  const byStage = (s: Stage) => (totals ?? []).filter((t) => t.stage === s).length;

  return (
    <Shell token={token} business={clientLabel(c)} active="customers" title="Customers" actions={<><a className={btnQuiet} href={`/crm/${token}/export?type=customers`}>Export CSV</a><Link className={btn} href={`/m/${token}/contacts/new`}>Add customer</Link></>}>
      <div className="flex flex-wrap gap-2">
        <Link href={`/crm/${token}/customers`} className={`rounded-full px-3 py-1.5 text-sm ${!stage ? "bg-neutral-900 text-white" : "bg-white text-neutral-700 ring-1 ring-neutral-200"}`}>All {(totals ?? []).length}</Link>
        {STAGES.map((s) => (
          <Link key={s.key} href={`/crm/${token}/customers?stage=${s.key}`} className={`rounded-full px-3 py-1.5 text-sm ${stage === s.key ? "bg-neutral-900 text-white" : "bg-white text-neutral-700 ring-1 ring-neutral-200"}`}>{s.label} {byStage(s.key)}</Link>
        ))}
      </div>
      <form className="mt-4 flex gap-2" action={`/crm/${token}/customers`}>
        {stage && <input type="hidden" name="stage" value={stage} />}
        <input name="q" defaultValue={sp.q ?? ""} placeholder="Search name, phone or email" className={`${input} max-w-sm`} />
        <button className={btnQuiet}>Search</button>
      </form>
      <div className="mt-4 overflow-hidden rounded-2xl border border-neutral-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-neutral-200 bg-neutral-50 text-xs uppercase tracking-wide text-neutral-500">
            <tr><th className="px-4 py-3 font-medium">Customer</th><th className="px-4 py-3 font-medium">First came from</th><th className="px-4 py-3 font-medium">Stage</th><th className="hidden px-4 py-3 font-medium lg:table-cell">Last activity</th><th className="hidden px-4 py-3 text-right font-medium md:table-cell">Value</th></tr>
          </thead>
          <tbody className="divide-y divide-neutral-100">
            {rows.map((r) => (
              <tr key={r.id} className="hover:bg-neutral-50">
                <td className="px-4 py-3"><Link href={`/crm/${token}/c/${r.id}`} className="font-medium hover:underline">{r.name || r.phone}</Link><div className="text-xs text-neutral-500">{[r.phone, r.email].filter(Boolean).join(" · ")}</div>{r.tags?.length ? <div className="mt-1 flex flex-wrap gap-1">{r.tags.map((t) => <span key={t} className="rounded bg-neutral-100 px-1.5 py-0.5 text-[11px] text-neutral-600">{t}</span>)}</div> : null}</td>
                <td className="px-4 py-3"><SourceBadge source={sources.get(r.id) ?? "other"} /></td>
                <td className="px-4 py-3"><StageBadge stage={r.stage} /></td>
                <td className="hidden max-w-sm px-4 py-3 lg:table-cell"><div className="truncate text-neutral-700">{r.last_message_preview ?? ""}</div><div className="text-xs text-neutral-500">{r.last_message_at ? when(r.last_message_at, tz) : `Added ${when(r.created_at, tz)}`}</div></td>
                <td className="hidden px-4 py-3 text-right md:table-cell">{money(r.job_value_pence)}</td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={5} className="px-4 py-10 text-center text-neutral-500">No customers yet.</td></tr>}
          </tbody>
        </table>
      </div>
      {(count ?? 0) > per && (
        <div className="mt-3 flex items-center gap-2 text-sm">
          {page > 1 && <Link className={btnQuiet} href={`/crm/${token}/customers?${new URLSearchParams({ ...(stage ? { stage } : {}), ...(sp.q ? { q: sp.q } : {}), page: String(page - 1) })}`}>Previous</Link>}
          <span className="text-neutral-500">Page {page} of {Math.ceil((count ?? 0) / per)}</span>
          {page * per < (count ?? 0) && <Link className={btnQuiet} href={`/crm/${token}/customers?${new URLSearchParams({ ...(stage ? { stage } : {}), ...(sp.q ? { q: sp.q } : {}), page: String(page + 1) })}`}>Next</Link>}
        </div>
      )}
    </Shell>
  );
}
