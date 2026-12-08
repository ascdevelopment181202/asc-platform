"use server";

import { redirect } from "next/navigation";
import { checkValue, clean, decode, encode, blockLabel, type BlockKind } from "@/lib/site-cms-pure";
import { publish, saveEdit, siteSettings } from "@/lib/site-cms";
import { clientFromForm } from "../../../m/[token]/data";

const str = (f: FormData, k: string) => String(f.get(k) ?? "");
const back = (token: string, page: string, msg: string, type: "ok" | "err" = "ok"): never =>
  redirect(`/crm/${token}/website?page=${encodeURIComponent(page)}&${type}=${encodeURIComponent(msg)}`);

export async function saveCopy(f: FormData) {
  const c = await clientFromForm(f);
  const path = str(f, "path");
  if (!(await siteSettings(c.id))) back(c.dashboard_token, path, "This website isn't connected to the editor yet.", "err");
  const n = Number(str(f, "n")) || 0;
  let saved = 0;
  for (let i = 0; i < n; i++) {
    const kind = str(f, `k${i}`) as BlockKind;
    if (!["title", "description", "text"].includes(kind)) continue;
    const find = str(f, `f${i}`);
    const was = clean(str(f, `c${i}`));
    const now = clean(str(f, `v${i}`));
    if (now === was) continue;
    const bad = checkValue(kind, now);
    if (bad) back(c.dashboard_token, path, `${blockLabel({ kind, tag: str(f, `t${i}`), raw: "", text: "", section: "" })} ${bad}. Nothing was saved.`, "err");
    await saveEdit(c.id, path, kind, find, now === decode(find).trim() ? find : encode(now));
    saved++;
  }
  back(c.dashboard_token, path, saved ? `Saved ${saved} change${saved === 1 ? "" : "s"}. Press Publish when you're ready for them to go live.` : "No changes to save.");
}

export async function publishCopy(f: FormData) {
  const c = await clientFromForm(f);
  const path = str(f, "path") || "/";
  try {
    const r = await publish(c.id);
    back(c.dashboard_token, path, r.changes ? `Publishing ${r.changes} change${r.changes === 1 ? "" : "s"}. Your site updates in about 2 minutes.` : "Rebuilding your site with the latest text. It updates in about 2 minutes.");
  } catch (e) {
    if ((e as { digest?: string }).digest?.startsWith("NEXT_REDIRECT")) throw e;
    back(c.dashboard_token, path, (e as Error).message, "err");
  }
}
