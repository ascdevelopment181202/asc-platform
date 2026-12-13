import { notFound } from "next/navigation";
import { db } from "@/lib/supabase";
import { clientLabel } from "@/lib/clients";
import { loadClient } from "../../../../m/[token]/data";
import { Flash, Shell } from "../../ui";
import { savePriceItem } from "../actions";
import { FlowNav, Wash, glass, pill, pounds } from "../ui";

export const dynamic = "force-dynamic";

type Item = { id: string; label: string; unit: string; price_pence: number; keywords: string[]; always: boolean; sort: number };
const UNITS = ["each", "m²", "visit", "job", "hour", "metre"];
const cell = "rounded-xl border border-white/80 bg-white/80 px-2.5 py-2 text-sm shadow-sm outline-none focus:ring-4 focus:ring-sky-100";

/** The price list Claude drafts quotes from. Changes apply to the next draft. */
export default async function Prices({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ ok?: string; err?: string }> }) {
  const { token } = await params;
  const c = await loadClient(token);
  if (!c) notFound();
  const sp = await searchParams;
  const { data } = await db().from("price_items").select("id, label, unit, price_pence, keywords, always, sort").eq("client_id", c.id).eq("active", true).order("sort").order("created_at").returns<Item[]>();
  const items = data ?? [];
  const row = (it?: Item) => (
    <form action={savePriceItem} className="grid grid-cols-12 items-center gap-2">
      <input type="hidden" name="token" value={token} />
      {it && <input type="hidden" name="id" value={it.id} />}
      <input name="label" defaultValue={it?.label} placeholder="e.g. Anti-slip treatment, shower tray" className={`${cell} col-span-12 md:col-span-4`} required aria-label="Item" />
      <select name="unit" defaultValue={it?.unit ?? "each"} className={`${cell} col-span-4 md:col-span-1`} aria-label="Unit">{UNITS.map((u) => <option key={u}>{u}</option>)}</select>
      <input name="price" defaultValue={it ? (it.price_pence / 100).toFixed(2) : ""} placeholder="£" inputMode="decimal" className={`${cell} col-span-4 md:col-span-1 text-right`} required aria-label="Price in pounds" />
      <input name="keywords" defaultValue={it?.keywords.join(", ")} placeholder="Words customers use: tray, shower" className={`${cell} col-span-12 md:col-span-3`} aria-label="Keywords" />
      <label className="col-span-4 flex items-center gap-1.5 text-xs font-medium text-slate-600 md:col-span-1"><input type="checkbox" name="always" defaultChecked={it?.always} className="accent-slate-900" />Every quote</label>
      <input type="hidden" name="sort" value={it?.sort ?? items.length + 1} />
      <div className="col-span-12 flex gap-1.5 md:col-span-2">
        <button className="flex-1 rounded-xl bg-slate-900 px-3 py-2 text-sm font-semibold text-white">{it ? "Save" : "Add"}</button>
        {it && <button name="remove" value="1" className="rounded-xl border border-white/80 bg-white/70 px-3 py-2 text-sm font-semibold text-rose-700">Remove</button>}
      </div>
    </form>
  );

  return (
    <Shell token={token} clientId={c.id} business={clientLabel(c)} active="flow" title="Price list" subtitle="Claude picks lines and quantities from this list. It never makes prices up.">
      <Wash>
        <FlowNav token={token} active="prices" />
        <Flash ok={sp.ok} err={sp.err} />
        <section className={`${glass} p-5`}>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <h2 className="text-base font-bold">Your prices</h2>
            <span className={`${pill} bg-slate-900/5 text-slate-600`}>{items.length} item{items.length === 1 ? "" : "s"}</span>
            <p className="w-full text-xs text-slate-500">Keywords help when Claude isn&apos;t available. Tick &quot;Every quote&quot; for things like a call-out charge. Prices are before VAT.</p>
          </div>
          <div className="space-y-2">
            {items.map((it) => <div key={it.id}>{row(it)}</div>)}
            <div className="rounded-2xl border border-dashed border-white/90 bg-white/30 p-2">{row()}</div>
          </div>
          {items.length > 0 && <p className="mt-4 text-xs text-slate-500">Cheapest line {pounds(Math.min(...items.map((i) => i.price_pence)))}, dearest {pounds(Math.max(...items.map((i) => i.price_pence)))}.</p>}
        </section>
      </Wash>
    </Shell>
  );
}
