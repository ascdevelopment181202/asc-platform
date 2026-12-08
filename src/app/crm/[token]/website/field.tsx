"use client";

import { useState } from "react";

/** One editable piece of website text, with a live character count where Google cuts text off. */
export function Field({ name, label, initial, limit, changed, rows }: { name: string; label: string; initial: string; limit?: number; changed?: boolean; rows: number }) {
  const [v, setV] = useState(initial);
  const edited = v.trim() !== initial.trim();
  const over = limit ? v.trim().length > limit : false;
  return (
    <label className="block">
      <span className="mb-1 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-neutral-500">
        {label}
        {changed && !edited && <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold normal-case tracking-normal text-amber-700 ring-1 ring-amber-100">Not published yet</span>}
        {edited && <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-semibold normal-case tracking-normal text-sky-700 ring-1 ring-sky-100">Unsaved</span>}
        {limit && <span className={`ml-auto font-medium normal-case tracking-normal ${over ? "text-red-600" : "text-neutral-400"}`}>{v.trim().length}/{limit}</span>}
      </span>
      <textarea name={name} value={v} onChange={(e) => setV(e.target.value)} rows={rows} className={`w-full resize-y rounded-xl border bg-white px-3 py-2 text-sm leading-relaxed shadow-sm outline-none transition focus:ring-4 ${over ? "border-red-300 focus:ring-red-50" : edited ? "border-sky-300 focus:ring-sky-50" : "border-neutral-200 focus:border-neutral-400 focus:ring-neutral-100"}`} />
    </label>
  );
}
