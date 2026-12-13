"use server";

import { redirect } from "next/navigation";
import { addJobPhoto, completeJob } from "@/lib/lead-flow-jobs";

const back = (token: string, key: "ok" | "err", msg: string): never => redirect(`/j/${token}?${key}=${encodeURIComponent(msg)}`);

/** A before or after photo from the technician's phone camera. */
export async function uploadPhoto(f: FormData) {
  const token = String(f.get("token") ?? "");
  const kind = f.get("kind") === "after" ? "after" : "before";
  const file = f.get("photo");
  if (!(file instanceof File) || !file.size) back(token, "err", "Take or choose a photo first.");
  const r = await addJobPhoto(token, kind, file as File);
  back(token, r.ok ? "ok" : "err", r.ok ? `${kind === "before" ? "Before" : "After"} photo saved.` : r.error ?? "Upload failed.");
}

/** Signature and notes, then done. */
export async function finishJob(f: FormData) {
  const token = String(f.get("token") ?? "");
  const r = await completeJob(token, String(f.get("signature") ?? ""), String(f.get("issues") ?? "").trim());
  back(token, r.ok ? "ok" : "err", r.ok ? "Job complete. Thanks!" : r.error ?? "Something went wrong.");
}

/** Same upload, called from the photo buttons (which shrink the photo first) and answering instead of redirecting. */
export async function uploadPhotoData(f: FormData): Promise<{ ok: boolean; error?: string }> {
  const token = String(f.get("token") ?? "");
  const kind = f.get("kind") === "after" ? "after" : "before";
  const file = f.get("photo");
  if (!(file instanceof File) || !file.size) return { ok: false, error: "Take or choose a photo first." };
  return addJobPhoto(token, kind, file);
}
