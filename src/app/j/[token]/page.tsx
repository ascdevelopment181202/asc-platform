import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { db, type Client } from "@/lib/supabase";
import { ASSETS_BUCKET } from "@/lib/env";
import { clientLabel } from "@/lib/clients";
import { brandOf } from "@/lib/brand";
import { leadByJobToken } from "@/lib/lead-flow-jobs";
import type { Doc } from "@/lib/crm";
import { finishJob, uploadPhoto } from "./actions";
import { SignaturePad } from "./signature";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Job sheet", robots: { index: false, follow: false } };
export const viewport: Viewport = { themeColor: "#0f1720", width: "device-width", initialScale: 1 };

type Props = { params: Promise<{ token: string }>; searchParams: Promise<{ ok?: string; err?: string }> };

const glass = "rounded-3xl border border-white/60 bg-white/70 p-5 shadow-[0_8px_30px_rgba(15,23,32,0.08)] backdrop-blur-xl";

/** The technician's job sheet (replaces Connecteam): what to do, photos, issues, the customer's signature. */
export default async function JobSheet({ params, searchParams }: Props) {
  const { token } = await params;
  const sp = await searchParams;
  const lead = await leadByJobToken(token);
  if (!lead) notFound();
  const [{ data: c }, { data: quote }, { data: appt }] = await Promise.all([
    db().from("clients").select("*").eq("id", lead.client_id).maybeSingle<Client>(),
    lead.quote_doc_id ? db().from("documents").select("*").eq("id", lead.quote_doc_id).maybeSingle<Doc>() : Promise.resolve({ data: null as Doc | null }),
    lead.appointment_id ? db().from("appointments").select("starts_at, address").eq("id", lead.appointment_id).maybeSingle<{ starts_at: string; address: string | null }>() : Promise.resolve({ data: null }),
  ]);
  if (!c) notFound();
  const brand = brandOf(c);
  const tz = c.timezone || "Europe/London";
  const photos = lead.job_photos ?? [];
  const signed = photos.length ? (await db().storage.from(ASSETS_BUCKET).createSignedUrls(photos.map((p) => p.path), 3600)).data ?? [] : [];
  const urlOf = (path: string) => signed.find((s) => s.path === path)?.signedUrl ?? undefined;
  const done = lead.stage === "done";
  const address = appt?.address || [lead.address, lead.postcode].filter(Boolean).join(", ");

  return (
    <div className="min-h-dvh bg-[radial-gradient(1200px_600px_at_0%_0%,#dbeafe_0%,transparent_60%),radial-gradient(900px_500px_at_100%_20%,#e0e7ff_0%,transparent_55%),linear-gradient(#f5f7fb,#eef1f6)] px-4 pb-16 pt-6 text-slate-900">
      <div className="mx-auto max-w-md space-y-4">
        <header className="rounded-3xl p-5 text-white shadow-lg" style={{ background: `linear-gradient(135deg, ${brand.color}, #0f1720)` }}>
          <p className="text-xs font-medium opacity-80">{clientLabel(c)} · {lead.tech_name ?? "Job sheet"}</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight">{lead.name || "Customer"}</h1>
          {appt && <p className="mt-1 text-sm opacity-90">{new Date(appt.starts_at).toLocaleString("en-GB", { weekday: "long", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: tz })}</p>}
          {address && <a className="mt-2 inline-block rounded-full bg-white/20 px-3 py-1 text-sm font-medium backdrop-blur" href={`https://maps.google.com/?q=${encodeURIComponent(address)}`}>📍 {address}</a>}
          {lead.phone && /^\+/.test(lead.phone) && <a className="ml-2 mt-2 inline-block rounded-full bg-white/20 px-3 py-1 text-sm font-medium backdrop-blur" href={`tel:${lead.phone}`}>Call</a>}
        </header>

        {(sp.ok || sp.err) && <p className={`rounded-2xl px-4 py-3 text-sm font-medium ${sp.err ? "bg-red-50 text-red-800" : "bg-emerald-50 text-emerald-800"}`}>{sp.err ?? sp.ok}</p>}

        <section className={glass}>
          <h2 className="text-sm font-semibold text-slate-500">What to do</h2>
          <ul className="mt-2 space-y-2">
            {(quote?.items ?? []).map((i, n) => (
              <li key={n} className="flex items-center gap-3 text-[15px]">
                <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${done ? "bg-emerald-500 text-white" : "bg-slate-100 text-slate-500"}`}>{done ? "✓" : n + 1}</span>
                <span className="flex-1">{i.description}</span>
                <span className="text-sm text-slate-500">× {i.quantity}</span>
              </li>
            ))}
            {!quote?.items?.length && <li className="text-sm text-slate-500">{lead.summary || "See the notes from the office."}</li>}
          </ul>
          {lead.message && <details className="mt-3 text-sm text-slate-600"><summary className="cursor-pointer font-medium">What the customer said</summary><p className="mt-2 whitespace-pre-wrap">{lead.message}</p></details>}
        </section>

        <section className={glass}>
          <h2 className="text-sm font-semibold text-slate-500">Photos</h2>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {photos.map((p) => (
              <div key={p.path} className="relative aspect-square overflow-hidden rounded-2xl bg-slate-100">
                {/* eslint-disable-next-line @next/next/no-img-element -- signed storage URLs expire hourly */}
                {urlOf(p.path) && <img src={urlOf(p.path)} alt={`${p.kind} photo`} className="h-full w-full object-cover" />}
                <span className="absolute bottom-1 left-1 rounded-md bg-black/60 px-1.5 text-[11px] font-medium text-white">{p.kind === "before" ? "Before" : "After"}</span>
              </div>
            ))}
          </div>
          {!done && (
            <div className="mt-3 grid grid-cols-2 gap-2">
              {(["before", "after"] as const).map((kind) => (
                <form key={kind} action={uploadPhoto} className="contents">
                  <input type="hidden" name="token" value={token} />
                  <input type="hidden" name="kind" value={kind} />
                  <label className="flex min-h-14 cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white/60 px-3 py-3 text-center text-sm font-semibold text-slate-700">
                    📷 {kind === "before" ? "Before photo" : "After photo"}
                    <input type="file" name="photo" accept="image/*" capture="environment" className="sr-only" required />
                    <button className="mt-2 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white">Upload</button>
                  </label>
                </form>
              ))}
            </div>
          )}
        </section>

        {done ? (
          <section className={`${glass} text-center`}>
            <p className="text-3xl">✅</p>
            <p className="mt-1 font-semibold">Job complete</p>
            <p className="text-sm text-slate-500">Signed and sent to the office.{lead.job_issues ? ` Issue noted: ${lead.job_issues}` : ""}</p>
          </section>
        ) : (
          <form action={finishJob} className={`${glass} space-y-3`}>
            <input type="hidden" name="token" value={token} />
            <label className="block text-sm font-semibold text-slate-500">
              Any issues?
              <textarea name="issues" rows={2} placeholder="e.g. one tray cracked underneath, needs a second visit" className="mt-1 w-full rounded-2xl border border-slate-200 bg-white/80 px-3 py-2 text-base font-normal text-slate-900 outline-none focus:ring-4 focus:ring-slate-200" />
            </label>
            <div>
              <p className="mb-1 text-sm font-semibold text-slate-500">Customer signature</p>
              <SignaturePad />
            </div>
            <button className="w-full rounded-2xl px-4 py-4 text-base font-bold text-white shadow-lg" style={{ background: brand.color }}>Complete job</button>
            <p className="text-center text-xs text-slate-500">Needs an after photo and the signature. The office is told straight away.</p>
          </form>
        )}
      </div>
    </div>
  );
}
