"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/supabase";
import { env, ASSETS_BUCKET } from "@/lib/env";
import { getSettings, saveConfig } from "@/lib/seo/store";
import { leadFlowConfig, type LeadFlowConfig } from "@/lib/lead-flow-pure";
import { clientFromForm, loadClient } from "../../../../m/[token]/data";

// Setup for the lead flow, done by the client (Paul or Jade) in their own CRM. Switching it on stays with ASC.

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const page = (token: string, anchor = "") => `/crm/${token}/flow/setup${anchor}`;
const done = (token: string, msg: string, anchor = ""): never => {
  revalidatePath(`/crm/${token}/flow`, "layout");
  redirect(`${page(token)}?ok=${encodeURIComponent(msg)}${anchor}`);
};

/** Merges a change into the saved lead flow settings without touching the on/off switch. */
async function patchFlow(clientId: string, patch: Partial<LeadFlowConfig>) {
  const s = await getSettings(clientId);
  const current = leadFlowConfig(s?.config ?? null);
  const raw = (s?.config as { leadFlow?: Record<string, unknown> } | undefined)?.leadFlow ?? {};
  const next = leadFlowConfig({ leadFlow: { ...raw, ...current, ...patch, enabled: current.enabled } });
  await saveConfig(clientId, { leadFlow: next });
  return next;
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 30);

/** Where a brochure PDF lives, and the stable public link customers are sent (it redirects to a fresh signed URL). */
export const brochureLink = async (clientId: string, key: string) => `${env.appUrl}/api/brochure/${clientId}/${key}`;

/** Step 1 of a brochure upload: a one-time signed URL so the PDF goes straight to storage, not through the server (no size limit issues). */
export async function brochureUploadTarget(token: string, label: string, size: number): Promise<{ ok: true; path: string; uploadToken: string; key: string } | { ok: false; error: string }> {
  const c = await loadClient(token);
  if (!c) return { ok: false, error: "This link isn't valid." };
  const key = slug(label);
  if (!key) return { ok: false, error: "Give the brochure a name first, e.g. Hotels." };
  if (size > 25 * 1024 * 1024) return { ok: false, error: "That PDF is over 25 MB. Export a smaller copy and try again." };
  const path = `brochures/${c.id}/${key}.pdf`;
  await db().storage.from(ASSETS_BUCKET).remove([path]).then(undefined, () => null);
  const { data, error } = await db().storage.from(ASSETS_BUCKET).createSignedUploadUrl(path);
  if (error || !data) return { ok: false, error: "Couldn't prepare the upload. Please try again." };
  return { ok: true, path: data.path, uploadToken: data.token, key };
}

/** Step 2: the PDF is in storage, so add (or replace) the brochure in the settings. */
export async function brochureSaved(token: string, label: string, keywords: string): Promise<{ ok: boolean; error?: string }> {
  const c = await loadClient(token);
  if (!c) return { ok: false, error: "This link isn't valid." };
  const key = slug(label);
  const s = await getSettings(c.id);
  const cfg = leadFlowConfig(s?.config ?? null);
  const kw = keywords.split(",").map((k) => k.trim().toLowerCase()).filter(Boolean).slice(0, 30);
  const entry = { key, label: label.trim().slice(0, 60), url: await brochureLink(c.id, key), keywords: kw.length ? kw : [label.trim().toLowerCase()] };
  const brochures = [...cfg.brochures.filter((b) => b.key !== key), entry];
  await patchFlow(c.id, { brochures, defaultBrochure: cfg.defaultBrochure ?? key });
  revalidatePath(page(token));
  return { ok: true };
}

/** A brochure that already lives online (their website, Google Drive shared link). */
export async function addBrochureLink(f: FormData) {
  const c = await clientFromForm(f);
  const label = str(f, "label");
  const url = str(f, "url");
  if (!slug(label) || !/^https:\/\/\S+$/.test(url)) redirect(`${page(c.dashboard_token)}?err=${encodeURIComponent("Add a name and a link starting https://")}#brochures`);
  const cfg = leadFlowConfig((await getSettings(c.id))?.config ?? null);
  const kw = str(f, "keywords").split(",").map((k) => k.trim().toLowerCase()).filter(Boolean);
  const entry = { key: slug(label), label: label.slice(0, 60), url, keywords: kw.length ? kw : [label.toLowerCase()] };
  await patchFlow(c.id, { brochures: [...cfg.brochures.filter((b) => b.key !== entry.key), entry], defaultBrochure: cfg.defaultBrochure ?? entry.key });
  done(c.dashboard_token, "Brochure added.", "#brochures");
}

export async function brochureEdit(f: FormData) {
  const c = await clientFromForm(f);
  const key = str(f, "key");
  const cfg = leadFlowConfig((await getSettings(c.id))?.config ?? null);
  if (f.get("remove") === "1") {
    await db().storage.from(ASSETS_BUCKET).remove([`brochures/${c.id}/${key}.pdf`]).then(undefined, () => null);
    const brochures = cfg.brochures.filter((b) => b.key !== key);
    await patchFlow(c.id, { brochures, defaultBrochure: cfg.defaultBrochure === key ? brochures[0]?.key ?? null : cfg.defaultBrochure });
    done(c.dashboard_token, "Brochure removed.", "#brochures");
  }
  if (f.get("default") === "1") {
    await patchFlow(c.id, { defaultBrochure: key });
    done(c.dashboard_token, "Default brochure set.", "#brochures");
  }
  const kw = str(f, "keywords").split(",").map((k) => k.trim().toLowerCase()).filter(Boolean).slice(0, 30);
  await patchFlow(c.id, { brochures: cfg.brochures.map((b) => (b.key === key ? { ...b, keywords: kw } : b)) });
  done(c.dashboard_token, "Saved.", "#brochures");
}

/** Office person and technicians. */
export async function saveTeam(f: FormData) {
  const c = await clientFromForm(f);
  const names = f.getAll("tech_name").map(String);
  const mobiles = f.getAll("tech_mobile").map(String);
  const technicians = names.map((name, i) => ({ name: name.trim(), mobile: (mobiles[i] ?? "").trim() })).filter((t) => t.name);
  await patchFlow(c.id, { officeName: str(f, "officeName") || "the office", technicians });
  done(c.dashboard_token, "Team saved.", "#team");
}

/** How messages read, VAT, and what the business does (for Claude). */
export async function saveMessages(f: FormData) {
  const c = await clientFromForm(f);
  const chase = [str(f, "chase1"), str(f, "chase2")].map(Number).filter((n) => n >= 1 && n <= 14);
  await patchFlow(c.id, {
    signOff: str(f, "signOff"),
    replyTo: str(f, "replyTo") || null,
    vatPercent: Number(str(f, "vatPercent") || 20),
    businessContext: str(f, "businessContext"),
    chaseDays: chase.length ? chase : [2, 5],
    sweepHour: Number(str(f, "sweepHour") || 7),
  });
  done(c.dashboard_token, "Saved.", "#messages");
}
