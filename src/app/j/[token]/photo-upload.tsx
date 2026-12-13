"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { uploadPhotoData } from "./actions";

/** Shrinks a phone photo to at most 1600px on its long side as a JPEG, so uploads stay well under the size limit. */
async function shrink(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) return file;
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return await new Promise<Blob>((res) => canvas.toBlob((b) => res(b ?? file), "image/jpeg", 0.82));
}

/** "Before photo" / "After photo" buttons that open the camera, shrink the shot and upload it. */
export function PhotoButtons({ token }: { token: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState<"before" | "after" | null>(null);
  const [err, setErr] = useState("");
  const inputs = { before: useRef<HTMLInputElement>(null), after: useRef<HTMLInputElement>(null) };

  const send = async (kind: "before" | "after", file: File | undefined) => {
    if (!file) return;
    setBusy(kind);
    setErr("");
    try {
      const blob = await shrink(file);
      const fd = new FormData();
      fd.set("token", token);
      fd.set("kind", kind);
      fd.set("photo", new File([blob], `${kind}.jpg`, { type: "image/jpeg" }));
      const r = await uploadPhotoData(fd);
      if (!r.ok) setErr(r.error ?? "Upload failed, try again.");
      router.refresh();
    } catch {
      setErr("Upload failed, try again.");
    } finally {
      setBusy(null);
      if (inputs[kind].current) inputs[kind].current!.value = "";
    }
  };

  return (
    <div className="mt-3">
      <div className="grid grid-cols-2 gap-2">
        {(["before", "after"] as const).map((kind) => (
          <label key={kind} className={`flex min-h-16 cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white/60 px-3 py-3 text-center text-sm font-semibold text-slate-700 transition active:scale-[0.98] ${busy === kind ? "opacity-60" : ""}`}>
            <span className="text-xl">{busy === kind ? "⏳" : "📷"}</span>
            {busy === kind ? "Uploading..." : kind === "before" ? "Before photo" : "After photo"}
            <input ref={inputs[kind]} type="file" accept="image/*" capture="environment" className="sr-only" disabled={!!busy} onChange={(e) => send(kind, e.target.files?.[0])} />
          </label>
        ))}
      </div>
      {err && <p className="mt-2 text-sm font-medium text-rose-700">{err}</p>}
    </div>
  );
}
