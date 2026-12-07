"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { quickStage } from "./actions";

type Stage = "new" | "quoted" | "booked" | "done" | "paid" | "lost";
export type BoardCard = { id: string; name: string; phone: string | null; phoneLabel: string; preview: string; valuePence: number | null; age: string; wa: string | null; source: string; sourceTone: string };

const COLS: { key: Stage; label: string; dot: string; ring: string }[] = [
  { key: "new", label: "New lead", dot: "bg-sky-500", ring: "ring-sky-300" },
  { key: "quoted", label: "Quoted", dot: "bg-violet-500", ring: "ring-violet-300" },
  { key: "booked", label: "Booked", dot: "bg-amber-500", ring: "ring-amber-300" },
  { key: "done", label: "Job done", dot: "bg-emerald-500", ring: "ring-emerald-300" },
  { key: "paid", label: "Paid", dot: "bg-green-600", ring: "ring-green-300" },
  { key: "lost", label: "Lost", dot: "bg-neutral-400", ring: "ring-neutral-300" },
];
const gbp = (p: number) => new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP", maximumFractionDigits: 0 }).format(p / 100);

function useMove(token: string, onMsg: (m: { ok: boolean; text: string }) => void) {
  const [pending, start] = useTransition();
  const move = (contactId: string, stage: Stage, undo: () => void) => {
    const f = new FormData();
    f.set("token", token);
    f.set("contactId", contactId);
    f.set("stage", stage);
    start(async () => {
      const r = await quickStage(f);
      if (!r.ok) undo();
      if (r.message) onMsg({ ok: r.ok, text: r.message });
    });
  };
  return { move, pending };
}

function Toast({ msg }: { msg: { ok: boolean; text: string } | null }) {
  if (!msg) return null;
  return <div role="status" className={`fixed bottom-24 left-1/2 z-40 -translate-x-1/2 rounded-xl px-4 py-2.5 text-sm font-medium text-white shadow-lg md:bottom-6 ${msg.ok ? "bg-neutral-900" : "bg-red-600"}`}>{msg.text}</div>;
}

/** Drag a card between columns (or pick a stage on a phone). Saves straight away. */
export function Board({ token, initial }: { token: string; initial: Record<Stage, BoardCard[]> }) {
  const [cols, setCols] = useState(initial);
  const [drag, setDrag] = useState<{ id: string; from: Stage } | null>(null);
  const [over, setOver] = useState<Stage | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const flash = (m: { ok: boolean; text: string }) => { setMsg(m); setTimeout(() => setMsg(null), 3500); };
  const { move } = useMove(token, flash);

  const shift = (id: string, from: Stage, to: Stage) => {
    if (from === to) return;
    const card = cols[from].find((c) => c.id === id);
    if (!card) return;
    const before = cols;
    setCols({ ...cols, [from]: cols[from].filter((c) => c.id !== id), [to]: [card, ...cols[to]] });
    move(id, to, () => setCols(before));
  };

  return (
    <>
      <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-3 sm:mx-0 sm:px-0">
        {COLS.map((col) => {
          const cards = cols[col.key];
          const total = cards.reduce((n, c) => n + (c.valuePence ?? 0), 0);
          return (
            <div key={col.key}
              onDragOver={(e) => { e.preventDefault(); setOver(col.key); }}
              onDragLeave={() => setOver((o) => (o === col.key ? null : o))}
              onDrop={(e) => { e.preventDefault(); setOver(null); if (drag) shift(drag.id, drag.from, col.key); setDrag(null); }}
              className={`flex w-[78vw] shrink-0 snap-start flex-col rounded-2xl bg-neutral-100/80 p-2 transition sm:w-[270px] ${over === col.key ? `ring-2 ${col.ring} bg-white` : ""}`}>
              <div className="flex items-center gap-2 px-2 pb-2 pt-1">
                <span className={`h-2 w-2 rounded-full ${col.dot}`} />
                <p className="text-sm font-semibold">{col.label}</p>
                <span className="rounded-full bg-white px-2 text-xs font-medium text-neutral-500">{cards.length}</span>
                {total > 0 && <span className="ml-auto text-xs font-medium text-neutral-500">{gbp(total)}</span>}
              </div>
              <div className="flex min-h-24 flex-col gap-2">
                {cards.map((c) => (
                  <article key={c.id} draggable onDragStart={() => setDrag({ id: c.id, from: col.key })} onDragEnd={() => setDrag(null)}
                    className={`group cursor-grab rounded-xl border border-neutral-200/80 bg-white p-3 shadow-[0_1px_2px_rgba(16,24,40,0.05)] transition hover:border-neutral-300 hover:shadow-md active:cursor-grabbing ${drag?.id === c.id ? "opacity-40" : ""}`}>
                    <div className="flex items-start gap-2">
                      <Link href={`/crm/${token}/c/${c.id}`} className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold hover:underline">{c.name}</p>
                        <p className="truncate text-xs text-neutral-500">{c.phoneLabel}</p>
                      </Link>
                      {c.valuePence != null && <span className="rounded-md bg-emerald-50 px-1.5 py-0.5 text-xs font-semibold text-emerald-700">{gbp(c.valuePence)}</span>}
                    </div>
                    {c.preview && <p className="mt-2 line-clamp-2 text-xs text-neutral-600">{c.preview}</p>}
                    <div className="mt-2.5 flex items-center gap-1.5">
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${c.sourceTone}`}>{c.source}</span>
                      <span className="text-[11px] text-neutral-400">{c.age}</span>
                      <div className="ml-auto flex items-center gap-1">
                        {c.phone && <a href={`tel:${c.phone}`} aria-label={`Call ${c.name}`} className="rounded-lg p-1.5 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2" /></svg></a>}
                        {c.wa && <a href={c.wa} target="_blank" rel="noopener" aria-label={`WhatsApp ${c.name}`} className="rounded-lg p-1.5 text-[#128c4b] hover:bg-emerald-50"><svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4"><path d="M12 2.2a9.8 9.8 0 0 0-8.4 14.8L2.2 21.8l4.9-1.3A9.8 9.8 0 1 0 12 2.2zm0 17.8a8 8 0 0 1-4.1-1.1l-.3-.2-2.9.8.8-2.8-.2-.3A8 8 0 1 1 12 20z" /></svg></a>}
                      </div>
                    </div>
                    <select aria-label="Move to stage" value={col.key} onChange={(e) => shift(c.id, col.key, e.target.value as Stage)} className="mt-2 w-full rounded-lg border border-neutral-200 bg-neutral-50 px-2 py-1 text-xs md:hidden">
                      {COLS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
                    </select>
                  </article>
                ))}
                {!cards.length && <p className="rounded-xl border border-dashed border-neutral-300 px-3 py-6 text-center text-xs text-neutral-400">Drop a customer here</p>}
              </div>
            </div>
          );
        })}
      </div>
      <Toast msg={msg} />
    </>
  );
}

/** Stage pill in the leads list that changes the stage in place. */
export function StagePicker({ token, contactId, stage }: { token: string; contactId: string; stage: Stage | null }) {
  const [value, setValue] = useState<Stage | "">(stage ?? "");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const { move, pending } = useMove(token, (m) => { setMsg(m); setTimeout(() => setMsg(null), 3500); });
  const tone: Record<string, string> = { new: "bg-sky-50 text-sky-800 ring-sky-200", quoted: "bg-violet-50 text-violet-800 ring-violet-200", booked: "bg-amber-50 text-amber-800 ring-amber-200", done: "bg-emerald-50 text-emerald-800 ring-emerald-200", paid: "bg-green-600 text-white ring-green-600", lost: "bg-neutral-100 text-neutral-600 ring-neutral-200", "": "bg-white text-neutral-500 ring-neutral-200" };
  return (
    <>
      <select aria-label="Stage" value={value} disabled={pending}
        onChange={(e) => { const prev = value; const next = e.target.value as Stage; setValue(next); move(contactId, next, () => setValue(prev)); }}
        className={`cursor-pointer appearance-none rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset outline-none ${tone[value]} ${pending ? "opacity-60" : ""}`}>
        {!value && <option value="">No stage</option>}
        {COLS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
      </select>
      <Toast msg={msg} />
    </>
  );
}
