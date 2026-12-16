"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db, type Client } from "@/lib/supabase";
import { approveWhatsAppCampaign, cancelWhatsAppCampaign, draftWhatsAppCampaign } from "@/lib/campaign-whatsapp";

// Behind the /admin Basic auth in src/proxy.ts.
const back = (q: string) => redirect(`/admin/campaigns?${q}`);
const msg = (e: unknown) => encodeURIComponent(e instanceof Error ? e.message : "Something went wrong.");

export async function draftAction(formData: FormData) {
  const clientId = String(formData.get("clientId") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const preview = String(formData.get("preview") ?? "").trim();
  const tag = String(formData.get("tag") ?? "").trim().toLowerCase();
  const perHour = Math.min(500, Math.max(20, Number(formData.get("perHour")) || 100));
  const drip = formData.get("mode") !== "all";
  const perDay = drip ? Math.min(250, Math.max(1, Number(formData.get("perDay")) || 20)) : null;
  if (!clientId || !name || !preview) back(`err=${encodeURIComponent("Pick a client, and give the campaign a name and the template text.")}`);
  const { data: c } = await db().from("clients").select("*").eq("id", clientId).maybeSingle<Client>();
  if (!c) back(`err=${encodeURIComponent("Client not found.")}`);
  try {
    await draftWhatsAppCampaign(c!, { name, preview, tag, perHour, perDay });
  } catch (e) {
    back(`err=${msg(e)}`);
  }
  revalidatePath("/admin/campaigns");
  back("ok=drafted");
}

export async function approveAction(formData: FormData) {
  const id = String(formData.get("id"));
  const start = String(formData.get("start") ?? "");
  const startAt = start ? new Date(`${start}:00Z`) : new Date();
  if (formData.get("confirm") !== "on") back(`err=${encodeURIComponent("Tick the box to confirm before approving.")}`);
  let r: Awaited<ReturnType<typeof approveWhatsAppCampaign>>;
  try {
    r = await approveWhatsAppCampaign(id, startAt < new Date() ? new Date() : startAt);
  } catch (e) {
    back(`err=${msg(e)}`);
  }
  revalidatePath("/admin/campaigns");
  back(`ok=approved&n=${r!.recipients}`);
}

export async function cancelAction(formData: FormData) {
  await cancelWhatsAppCampaign(String(formData.get("id")));
  revalidatePath("/admin/campaigns");
  back("ok=cancelled");
}
