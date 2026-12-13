"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@supabase/supabase-js";
import { brochureSaved, brochureUploadTarget } from "./actions";

const BUCKET = "client-assets";

/** Upload a brochure PDF straight to storage (any size up to 25 MB), then save it to the lead flow settings. */
export function BrochureUpload({ token, supabaseUrl, supabaseAnonKey, suggestions }: { token: string; supabaseUrl: string; supabaseAnonKey: string; suggestions: string[] }) {
  const supabase = useMemo(() => createClient(supabaseUrl, supabaseAnonKey), [supabaseUrl, supabaseAnonKey]);
  const router = useRouter();
  const [label, setLabel] = useState("");
  const [keywords, setKeywords] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const upload = async () => {
    if (!label.trim()) return setMsg({ ok: false, text: "Give it a name first, e.g. Hotels." });
    if (!file) return setMsg({ ok: false, text: "Choose the PDF." });
    if (file.type !== "application/pdf" && !/\.pdf$/i.test(file.name)) return setMsg({ ok: false, text: "That isn't a PDF." });
    setBusy(true);
    setMsg(null);
    try {
      const t = await brochureUploadTarget(token, label, file.size);
      if (!t.ok) throw new Error(t.error);
      const { error } = await supabase.storage.from(BUCKET).uploadToSignedUrl(t.path, t.uploadToken, file, { contentType: "application/pdf" });
      if (error) throw new Error("The upload didn't finish. Check your connection and try again.");
      const saved = await brochureSaved(token, label, keywords);
      if (!saved.ok) throw new Error(saved.error ?? "Couldn't save it.");
      setMsg({ ok: true, text: `${label} brochure uploaded.` });
      setLabel("");
      setKeywords("");
      setFile(null);
      router.refresh();
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : "Something went wrong." });
    } finally {
      setBusy(false);
    }
  };

  const field = "w-full rounded-xl border border-white/80 bg-white/80 px-3 py-2.5 text-sm shadow-sm outline-none focus:ring-4 focus:ring-sky-100";
  return (
    <div className="rounded-2xl border border-dashed border-slate-300/80 bg-white/40 p-4">
      <p className="text-sm font-bold">Upload a brochure</p>
      <div className="mt-3 grid gap-2 md:grid-cols-[1fr_1.4fr]">
        <div>
          <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Who it's for, e.g. Hotels" list="brochure-names" className={field} aria-label="Brochure name" />
          <datalist id="brochure-names">{suggestions.map((s) => <option key={s} value={s} />)}</datalist>
        </div>
        <input value={keywords} onChange={(e) => setKeywords(e.target.value)} placeholder="Words that mean it's for them: hotel, guest rooms, IHG" className={field} aria-label="Keywords" />
      </div>
      <label className={`mt-2 flex min-h-20 cursor-pointer flex-col items-center justify-center rounded-2xl border border-white/80 bg-white/70 px-4 py-4 text-center text-sm transition hover:bg-white ${file ? "text-slate-900" : "text-slate-500"}`}>
        <span className="text-2xl">📄</span>
        <span className="font-semibold">{file ? file.name : "Choose the PDF"}</span>
        {file && <span className="text-xs text-slate-500">{(file.size / 1024 / 1024).toFixed(1)} MB</span>}
        <input type="file" accept="application/pdf,.pdf" className="sr-only" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
      </label>
      <div className="mt-3 flex items-center gap-3">
        <button type="button" onClick={upload} disabled={busy} className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow disabled:opacity-50">{busy ? "Uploading..." : "Upload brochure"}</button>
        {msg && <p className={`text-sm font-medium ${msg.ok ? "text-emerald-700" : "text-rose-700"}`}>{msg.text}</p>}
      </div>
    </div>
  );
}
