"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSettings, saveConfig } from "@/lib/seo/store";
import { leadFlowConfig } from "@/lib/lead-flow-pure";

// Behind the /admin Basic auth in src/proxy.ts.

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

/**
 * Lead flow settings for one client. Brochures are one per line: key | label | https://link | keyword, keyword
 * e.g. hotel | Hotels | https://.../hotels.pdf | hotel, guest rooms, ihg, hilton
 */
export async function saveLeadFlow(f: FormData) {
  const id = str(f, "clientId");
  const back = `/admin/clients/${id}`;
  const brochures = str(f, "brochures").split("\n").map((line) => line.split("|").map((x) => x.trim())).filter((p) => p.length >= 3).map(([key, label, url, kw]) => ({ key, label, url, keywords: (kw ?? "").split(",").map((k) => k.trim()).filter(Boolean) }));
  const raw = {
    enabled: f.get("enabled") === "on",
    brochures,
    defaultBrochure: str(f, "defaultBrochure") || null,
    required: ["address", "photos", "sizes", "surface"].filter((d) => f.get(`req_${d}`) === "on"),
    chaseDays: str(f, "chaseDays").split(/[,\s]+/).map(Number).filter(Boolean),
    sweepHour: Number(str(f, "sweepHour") || 7),
    officeName: str(f, "officeName"),
    signOff: str(f, "signOff"),
    replyTo: str(f, "replyTo") || null,
    inbox: str(f, "inbox") || null,
    businessContext: str(f, "businessContext"),
    technicians: str(f, "technicians").split("\n").map((l) => l.split("|").map((x) => x.trim())).filter((p) => p[0]).map(([name, mobile]) => ({ name, mobile: mobile ?? "" })),
    vatPercent: Number(str(f, "vatPercent") || 20),
  };
  const clean = leadFlowConfig({ leadFlow: raw }); // drops anything malformed, so the saved config always reads back the same
  const dropped = brochures.length - clean.brochures.length;
  await getSettings(id);
  await saveConfig(id, { leadFlow: clean });
  revalidatePath(back);
  redirect(`${back}?flow_ok=${encodeURIComponent(`Lead flow saved${clean.enabled ? " and on" : " (off)"}.${dropped > 0 ? ` ${dropped} brochure line${dropped === 1 ? " was" : "s were"} skipped: each needs a key, a label and an https link.` : ""}`)}#leadflow`);
}
