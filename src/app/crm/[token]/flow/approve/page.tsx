import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/supabase";
import { ASSETS_BUCKET } from "@/lib/env";
import { clientLabel } from "@/lib/clients";
import type { Doc } from "@/lib/crm";
import { leadFlowConfig, type Lead } from "@/lib/lead-flow";
import { loadClient } from "../../../../m/[token]/data";
import { Flash, Shell } from "../../ui";
import { approveQuotes } from "../actions";
import { FlowNav, Wash, glass, pill, pounds } from "../ui";

export const dynamic = "force-dynamic";

/** Monday morning: every draft Claude made this week on one screen, tick and send. */
export default async function Approve({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ ok?: string; err?: string }> }) {
  const { token } = await params;
  const c = await loadClient(token);
  if (!c) notFound();
  const sp = await searchParams;
  const { data: s } = await db().from("seo_settings").select("config").eq("client_id", c.id).maybeSingle<{ config: unknown }>();
  const cfg = leadFlowConfig(s?.config ?? null);
  const { data: rows } = await db().from("leads").select("*").eq("client_id", c.id).eq("stage", "ready_to_quote").not("quote_doc_id", "is", null).order("created_at").limit(100).returns<Lead[]>();
  const leads = rows ?? [];
  const { data: docs } = leads.length ? await db().from("documents").select("*").in("id", leads.map((l) => l.quote_doc_id!)).eq("status", "draft").returns<Doc[]>() : { data: [] as Doc[] };
  const ready = leads.map((l) => ({ l, d: (docs ?? []).find((d) => d.id === l.quote_doc_id) })).filter((x): x is { l: Lead; d: Doc } => !!x.d);
  const paths = ready.flatMap(({ l }) => l.photos.slice(0, 4));
  const { data: signed } = paths.length ? await db().storage.from(ASSETS_BUCKET).createSignedUrls(paths, 3600) : { data: [] };
  const urlOf = (p: string) => signed?.find((x) => x.path === p)?.signedUrl ?? undefined;
  const total = ready.reduce((n, x) => n + x.d.subtotal_pence, 0);

  return (
    <Shell token={token} clientId={c.id} business={clientLabel(c)} active="flow" title="Monday approvals" subtitle="Every quote Claude drafted, ready for a quick check.">
      <Wash>
        <FlowNav token={token} active="approve" counts={{ approve: ready.length }} />
        <Flash ok={sp.ok} err={sp.err} />
        {!ready.length ? (
          <div className={`${glass} p-10 text-center`}>
            <p className="text-3xl">☕</p>
            <p className="mt-2 font-semibold">Nothing waiting</p>
            <p className="text-sm text-slate-500">Quotes appear here as soon as an enquiry has everything Claude needs.</p>
            <Link href={`/crm/${token}/flow/prices`} className="mt-3 inline-block text-sm font-semibold text-sky-700 hover:underline">Check the price list</Link>
          </div>
        ) : (
          <form action={approveQuotes} className="space-y-4">
            <input type="hidden" name="token" value={token} />
            <div className={`${glass} sticky top-[72px] z-10 flex flex-wrap items-center gap-3 p-4`}>
              <div>
                <p className="text-sm font-bold">{ready.length} quote{ready.length === 1 ? "" : "s"} · {pounds(total)} + VAT</p>
                <p className="text-xs text-slate-500">Untick any to hold back. Change a quantity and the total updates when it&apos;s sent.</p>
              </div>
              <button className="ml-auto rounded-2xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white shadow-lg transition hover:bg-emerald-500">✓ Looks right, send</button>
            </div>
            {ready.map(({ l, d }) => (
              <section key={l.id} className={`${glass} p-5`}>
                <div className="flex flex-wrap items-start gap-4">
                  <input type="checkbox" name="approve" value={l.id} defaultChecked className="mt-1 h-5 w-5 accent-emerald-600" aria-label={`Approve ${l.name ?? "quote"}`} />
                  <div className="min-w-[260px] flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link href={`/crm/${token}/flow?lead=${l.id}`} className="text-base font-bold hover:underline">{l.name || l.email || "Customer"}</Link>
                      {cfg.brochures.find((b) => b.key === l.industry) && <span className={`${pill} bg-violet-100/80 text-violet-700`}>{cfg.brochures.find((b) => b.key === l.industry)!.label}</span>}
                      <span className="text-xs text-slate-500">{[l.summary, [l.address, l.postcode].filter(Boolean).join(", ")].filter(Boolean).join(" · ")}</span>
                    </div>
                    <div className="mt-3 space-y-1.5">
                      {d.items.map((it, i) => (
                        <div key={i} className="flex items-center gap-2 text-sm">
                          <span className="flex-1">{it.description}</span>
                          <input type="number" name={`q:${l.id}:${i}`} defaultValue={it.quantity} min={0} step="any" className="w-20 rounded-xl border border-white/80 bg-white/80 px-2 py-1.5 text-right text-sm shadow-sm" aria-label={`Quantity for ${it.description}`} />
                          <span className="w-20 text-right text-xs text-slate-500">× {pounds(it.unitPence)}</span>
                          <b className="w-20 text-right">{pounds(it.quantity * it.unitPence)}</b>
                        </div>
                      ))}
                    </div>
                    <div className="mt-3 flex border-t border-slate-200/70 pt-2 text-base font-bold"><span className="flex-1">Total</span>{pounds(d.subtotal_pence)} + VAT</div>
                  </div>
                  {l.photos.length > 0 && (
                    <div className="grid w-44 grid-cols-2 gap-1.5">
                      {l.photos.slice(0, 4).map((p) => urlOf(p) && (
                        <a key={p} href={urlOf(p)} target="_blank" rel="noreferrer" className="block aspect-square overflow-hidden rounded-xl">
                          {/* eslint-disable-next-line @next/next/no-img-element -- signed storage URLs expire hourly */}
                          <img src={urlOf(p)} alt="Customer photo" className="h-full w-full object-cover" />
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              </section>
            ))}
          </form>
        )}
      </Wash>
    </Shell>
  );
}
