import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/supabase";
import { clientLabel } from "@/lib/clients";
import { leadFlowConfig } from "@/lib/lead-flow-pure";
import { loadClient } from "../../../../m/[token]/data";
import { Flash, Shell } from "../../ui";
import { FlowNav, Wash, glass, pill } from "../ui";
import { addBrochureLink, brochureEdit, saveMessages, saveTeam } from "./actions";
import { BrochureUpload } from "./brochure-upload";

export const dynamic = "force-dynamic";

const field = "w-full rounded-xl border border-white/80 bg-white/80 px-3 py-2.5 text-sm shadow-sm outline-none focus:ring-4 focus:ring-sky-100";
const btn = "rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow transition hover:bg-slate-700";
const btnQuiet = "rounded-xl border border-white/80 bg-white/70 px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-white";
const SUGGEST = ["Hotels", "Care homes", "Housebuilders", "Homeowners", "Letting agents", "Schools", "Hospitals"];

/** Everything the lead flow needs from the business, filled in by Paul or Jade: prices, brochures, team, messages. */
export default async function Setup({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ ok?: string; err?: string }> }) {
  const { token } = await params;
  const c = await loadClient(token);
  if (!c) notFound();
  const sp = await searchParams;
  const [{ data: s }, { count: prices }] = await Promise.all([
    db().from("seo_settings").select("config").eq("client_id", c.id).maybeSingle<{ config: unknown }>(),
    db().from("price_items").select("id", { count: "exact", head: true }).eq("client_id", c.id).eq("active", true),
  ]);
  const cfg = leadFlowConfig(s?.config ?? null);
  const steps = [
    { done: (prices ?? 0) > 0, title: "Price list", text: `${prices ?? 0} item${prices === 1 ? "" : "s"}. Claude builds every quote from these.`, href: `/crm/${token}/flow/prices`, cta: "Edit prices" },
    { done: cfg.brochures.length > 0, title: "Brochures", text: cfg.brochures.length ? cfg.brochures.map((b) => b.label).join(", ") : "One PDF for each kind of customer.", href: "#brochures", cta: "Add brochures" },
    { done: cfg.technicians.length > 0, title: "Team", text: cfg.technicians.length ? `${cfg.technicians.map((t) => t.name).join(", ")}${cfg.officeName !== "the office" ? `, office: ${cfg.officeName}` : ""}` : "Technicians get job sheets by text.", href: "#team", cta: "Add the team" },
    { done: !!cfg.signOff, title: "Messages", text: cfg.signOff ? `Signed "${cfg.signOff}", VAT ${cfg.vatPercent}%` : "How messages are signed, VAT, and what you do.", href: "#messages", cta: "Set up" },
    { done: cfg.enabled, title: "Switched on", text: cfg.enabled ? "Live: every new enquiry runs through the flow." : "ASC switches it on once the steps above are done.", href: null, cta: null },
  ];
  const doneCount = steps.filter((x) => x.done).length;
  const techRows = [...cfg.technicians, { name: "", mobile: "" }, { name: "", mobile: "" }].slice(0, Math.max(cfg.technicians.length + 2, 3));

  return (
    <Shell token={token} clientId={c.id} business={clientLabel(c)} active="flow" title="Lead flow setup" subtitle="Five steps, about 15 minutes. Change any of it later.">
      <Wash>
        <FlowNav token={token} active="setup" />
        <Flash ok={sp.ok} err={sp.err} />

        <section className={`${glass} mb-6 p-6`}>
          <div className="flex flex-wrap items-end gap-4">
            <div>
              <p className="text-sm font-semibold text-slate-500">Setup</p>
              <h2 className="text-2xl font-bold tracking-tight">{doneCount === steps.length ? "All set" : `${doneCount} of ${steps.length} done`}</h2>
            </div>
            <div className="ml-auto h-2.5 w-full max-w-sm overflow-hidden rounded-full bg-white/70 md:w-72">
              <div className="h-full rounded-full bg-gradient-to-r from-sky-500 to-emerald-500 transition-all" style={{ width: `${(doneCount / steps.length) * 100}%` }} />
            </div>
          </div>
          <ol className="mt-5 grid gap-3 md:grid-cols-5">
            {steps.map((x, i) => (
              <li key={x.title} className={`rounded-2xl p-4 ${x.done ? "bg-emerald-50/80 ring-1 ring-emerald-200/70" : "bg-white/60 ring-1 ring-white/80"}`}>
                <div className="flex items-center gap-2">
                  <span className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${x.done ? "bg-emerald-500 text-white" : "bg-slate-900/5 text-slate-600"}`}>{x.done ? "✓" : i + 1}</span>
                  <b className="text-sm">{x.title}</b>
                </div>
                <p className="mt-2 line-clamp-3 text-xs text-slate-600">{x.text}</p>
                {x.href && !x.done && (x.href.startsWith("#") ? <a href={x.href} className="mt-2 inline-block text-xs font-semibold text-sky-700 hover:underline">{x.cta} →</a> : <Link href={x.href} className="mt-2 inline-block text-xs font-semibold text-sky-700 hover:underline">{x.cta} →</Link>)}
              </li>
            ))}
          </ol>
        </section>

        <div className="grid gap-6 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
          <section id="brochures" className={`${glass} scroll-mt-24 p-6`}>
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold">Brochures</h2>
              <span className={`${pill} bg-slate-900/5 text-slate-600`}>{cfg.brochures.length}</span>
              <p className="w-full text-sm text-slate-500">Each new enquiry gets the brochure for their kind of business in the first reply. Claude picks it from what they write; the keywords help it decide.</p>
            </div>
            <div className="space-y-2">
              {cfg.brochures.map((b) => (
                <form key={b.key} action={brochureEdit} className="flex flex-wrap items-center gap-2 rounded-2xl bg-white/60 p-3 ring-1 ring-white/80">
                  <input type="hidden" name="token" value={token} />
                  <input type="hidden" name="key" value={b.key} />
                  <span className="flex h-12 w-9 shrink-0 items-center justify-center rounded-md bg-gradient-to-b from-sky-500 to-indigo-600 text-[10px] font-bold text-white shadow">PDF</span>
                  <div className="min-w-[140px] flex-1">
                    <p className="text-sm font-bold">{b.label} {cfg.defaultBrochure === b.key && <span className={`${pill} ml-1 bg-emerald-100 text-emerald-700`}>Default</span>}</p>
                    <a href={b.url} target="_blank" rel="noreferrer" className="text-xs font-medium text-sky-700 hover:underline">Open</a>
                  </div>
                  <input name="keywords" defaultValue={b.keywords.join(", ")} className={`${field} min-w-[200px] flex-[2]`} aria-label={`Keywords for ${b.label}`} />
                  <button className={btnQuiet}>Save</button>
                  {cfg.defaultBrochure !== b.key && <button name="default" value="1" className={btnQuiet} title="Sent when nothing else matches">Make default</button>}
                  <button name="remove" value="1" className={`${btnQuiet} text-rose-700`}>Remove</button>
                </form>
              ))}
              {!cfg.brochures.length && <p className="rounded-2xl bg-white/40 px-4 py-6 text-center text-sm text-slate-500">No brochures yet. Add one below.</p>}
            </div>
            <div className="mt-4">
              <BrochureUpload token={token} supabaseUrl={process.env.NEXT_PUBLIC_SUPABASE_URL ?? ""} supabaseAnonKey={process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? ""} suggestions={SUGGEST.filter((x) => !cfg.brochures.some((b) => b.label.toLowerCase() === x.toLowerCase()))} />
            </div>
            <details className="mt-3 text-sm">
              <summary className="cursor-pointer font-semibold text-slate-600">Already online? Add a link instead</summary>
              <form action={addBrochureLink} className="mt-3 grid gap-2 md:grid-cols-[1fr_1.4fr_1.4fr_auto]">
                <input type="hidden" name="token" value={token} />
                <input name="label" placeholder="e.g. Care homes" className={field} aria-label="Brochure name" required />
                <input name="url" type="url" placeholder="https://..." className={field} aria-label="Link" required />
                <input name="keywords" placeholder="care home, residents, nursing" className={field} aria-label="Keywords" />
                <button className={btn}>Add</button>
              </form>
            </details>
          </section>

          <div className="space-y-6">
            <section id="team" className={`${glass} scroll-mt-24 p-6`}>
              <h2 className="text-lg font-bold">Team</h2>
              <p className="mb-4 text-sm text-slate-500">Technicians get each job sheet by text when it&apos;s booked. The office person gets the call and invoice tasks.</p>
              <form action={saveTeam} className="space-y-3">
                <input type="hidden" name="token" value={token} />
                <label className="block text-xs font-semibold text-slate-600">Office person<input name="officeName" defaultValue={cfg.officeName === "the office" ? "" : cfg.officeName} placeholder="e.g. Jade" className={`${field} mt-1`} /></label>
                <div>
                  <p className="text-xs font-semibold text-slate-600">Technicians</p>
                  <div className="mt-1 space-y-2">
                    {techRows.map((t, i) => (
                      <div key={i} className="grid grid-cols-[1fr_1.2fr] gap-2">
                        <input name="tech_name" defaultValue={t.name} placeholder="Name" className={field} aria-label={`Technician ${i + 1} name`} />
                        <input name="tech_mobile" defaultValue={t.mobile} placeholder="Mobile, e.g. 07700 900123" inputMode="tel" className={field} aria-label={`Technician ${i + 1} mobile`} />
                      </div>
                    ))}
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">Need more rows? Save, and two empty ones appear.</p>
                </div>
                <button className={btn}>Save team</button>
              </form>
            </section>

            <section id="messages" className={`${glass} scroll-mt-24 p-6`}>
              <h2 className="text-lg font-bold">Messages and quotes</h2>
              <p className="mb-4 text-sm text-slate-500">How customers hear from you, and what Claude needs to know about the business.</p>
              <form action={saveMessages} className="grid grid-cols-2 gap-3">
                <input type="hidden" name="token" value={token} />
                <label className="col-span-2 text-xs font-semibold text-slate-600">Sign messages as<input name="signOff" defaultValue={cfg.signOff} placeholder={`e.g. Paul, ${clientLabel(c)}`} className={`${field} mt-1`} /></label>
                <label className="col-span-2 text-xs font-semibold text-slate-600">Customer replies go to<input name="replyTo" type="email" defaultValue={cfg.replyTo ?? ""} placeholder="enquiries@..." className={`${field} mt-1`} /></label>
                <label className="text-xs font-semibold text-slate-600">VAT on quotes<select name="vatPercent" defaultValue={String(cfg.vatPercent)} className={`${field} mt-1`}><option value="20">20%</option><option value="5">5%</option><option value="0">None</option></select></label>
                <label className="text-xs font-semibold text-slate-600">Morning sweep<select name="sweepHour" defaultValue={String(cfg.sweepHour)} className={`${field} mt-1`}>{[6, 7, 8, 9].map((h) => <option key={h} value={h}>{h}am</option>)}</select></label>
                <label className="text-xs font-semibold text-slate-600">First chase (day)<input name="chase1" type="number" min={1} max={14} defaultValue={cfg.chaseDays[0] ?? 2} className={`${field} mt-1`} /></label>
                <label className="text-xs font-semibold text-slate-600">Last chase (day)<input name="chase2" type="number" min={1} max={14} defaultValue={cfg.chaseDays[1] ?? 5} className={`${field} mt-1`} /></label>
                <label className="col-span-2 text-xs font-semibold text-slate-600">What the business does (for Claude)<textarea name="businessContext" rows={3} defaultValue={cfg.businessContext} placeholder="Repairs and anti-slip treatment for baths, shower trays, tiles, worktops and uPVC, for hotels, care homes, housebuilders and homeowners." className={`${field} mt-1`} /></label>
                <button className={`${btn} col-span-2`}>Save</button>
              </form>
            </section>
          </div>
        </div>
      </Wash>
    </Shell>
  );
}
