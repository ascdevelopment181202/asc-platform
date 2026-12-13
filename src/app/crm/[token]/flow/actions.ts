"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/supabase";
import { checkLead, type Lead } from "@/lib/lead-flow";
import { clientFromForm } from "../../../m/[token]/data";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

async function leadFrom(f: FormData) {
  const c = await clientFromForm(f);
  const id = str(f, "leadId");
  if (!/^[0-9a-f-]{36}$/.test(id)) throw new Error("Lead not found");
  const { data: lead } = await db().from("leads").select("*").eq("id", id).eq("client_id", c.id).maybeSingle<Lead>();
  if (!lead) throw new Error("Lead not found");
  return { c, lead, page: `/crm/${c.dashboard_token}/flow?lead=${lead.id}` };
}

const done = (page: string, msg: string): never => {
  revalidatePath(page.split("?")[0]);
  redirect(`${page}&ok=${encodeURIComponent(msg)}`);
};

const note = (l: Lead, kind: string, body: string) => db().from("lead_events").insert({ lead_id: l.id, client_id: l.client_id, kind, body });

/** Runs Claude's check again, e.g. after editing the details by hand. */
export async function recheckLead(f: FormData) {
  const { lead, page } = await leadFrom(f);
  await checkLead(lead.id, "manual");
  done(page, "Checked again.");
}

/** The office has what it needs (from a call, say): straight to Ready to quote, chasing stops. */
export async function markComplete(f: FormData) {
  const { lead, page } = await leadFrom(f);
  const now = new Date().toISOString();
  await db().from("leads").update({ stage: "ready_to_quote", missing: [], stage_changed_at: now, updated_at: now }).eq("id", lead.id);
  await note(lead, "stage", `${lead.stage} → ready_to_quote (marked complete by hand)`);
  done(page, "Moved to Ready to quote.");
}

/** Fills in what the customer said on the phone, then re-checks. */
export async function saveFacts(f: FormData) {
  const { lead, page } = await leadFrom(f);
  const patch = { address: str(f, "address") || null, postcode: str(f, "postcode") || null, surface: str(f, "surface") || null, sizes: str(f, "sizes") || null, updated_at: new Date().toISOString() };
  const photos = Math.max(0, Math.min(50, Number(str(f, "photo_count")) || 0));
  await db().from("leads").update({ ...patch, photo_count: Math.max(lead.photo_count, photos) }).eq("id", lead.id);
  await note(lead, "note", "Details updated by hand");
  await checkLead(lead.id, "manual");
  done(page, "Saved and checked.");
}

/** Not going ahead: off the board, with the reason kept for later reporting. */
export async function closeLead(f: FormData) {
  const { lead, page } = await leadFrom(f);
  const reason = str(f, "reason").slice(0, 200) || "No reason given";
  const now = new Date().toISOString();
  await db().from("leads").update({ stage: "lost", stage_changed_at: now, updated_at: now }).eq("id", lead.id);
  await note(lead, "stage", `${lead.stage} → lost: ${reason}`);
  done(page, "Closed as lost.");
}
