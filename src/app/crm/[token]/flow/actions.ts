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
  const { draftQuote } = await import("@/lib/lead-flow-jobs");
  await draftQuote(lead.id).catch(() => null);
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
  await db().from("leads").update({ stage: "lost", stage_changed_at: now, lost_reason: reason, updated_at: now }).eq("id", lead.id);
  await note(lead, "stage", `${lead.stage} → lost: ${reason}`);
  done(page, "Closed as lost.");
}

// ---------- Weeks 2 and 3 ----------

/** Monday approval: every ticked draft goes out, with any quantities changed on screen. */
export async function approveQuotes(f: FormData) {
  const c = await clientFromForm(f);
  const page = `/crm/${c.dashboard_token}/flow/approve`;
  const ids = f.getAll("approve").map(String).filter((id) => /^[0-9a-f-]{36}$/.test(id));
  if (!ids.length) redirect(`${page}?err=${encodeURIComponent("Tick at least one quote.")}`);
  const picks = ids.map((leadId) => {
    const quantities: number[] = [];
    for (let i = 0; i < 40; i++) {
      const v = f.get(`q:${leadId}:${i}`);
      if (v === null) break;
      quantities.push(Math.max(0, Math.min(999, Number(v) || 0)));
    }
    return { leadId, quantities };
  });
  const { sendQuotes } = await import("@/lib/lead-flow-jobs");
  const r = await sendQuotes(c, picks);
  revalidatePath(`/crm/${c.dashboard_token}/flow`);
  redirect(`${page}?ok=${encodeURIComponent(`${r.sent} quote${r.sent === 1 ? "" : "s"} sent.${r.failed.length ? ` Couldn't reach: ${r.failed.join(", ")}.` : ""}`)}`);
}

/** Book a won job into the diary with a technician. */
export async function bookLead(f: FormData) {
  const { c, lead, page } = await leadFrom(f);
  const { bookJob } = await import("@/lib/lead-flow-jobs");
  const r = await bookJob(c, lead.id, str(f, "date"), str(f, "time") || "08:00", str(f, "tech"));
  revalidatePath(page.split("?")[0]);
  redirect(`${page}&${r.ok ? "ok" : "err"}=${encodeURIComponent(r.ok ? "Booked. The customer and technician have been told." : r.error ?? "Couldn't book it.")}`);
}

/** Jade's one click: invoice from the quote, then the review request. */
export async function invoiceLead(f: FormData) {
  const { c, lead, page } = await leadFrom(f);
  const { invoiceJob } = await import("@/lib/lead-flow-jobs");
  const r = await invoiceJob(c, lead.id);
  revalidatePath(page.split("?")[0]);
  redirect(`${page}&${r.ok ? "ok" : "err"}=${encodeURIComponent(r.ok ? "Invoice sent. The review request follows." : r.error ?? "Couldn't invoice it.")}`);
}

/** Draft (or re-draft) the quote for a lead that's ready. */
export async function redraftQuote(f: FormData) {
  const { lead, page } = await leadFrom(f);
  if (lead.quote_doc_id) {
    await db().from("documents").update({ status: "void" }).eq("id", lead.quote_doc_id).eq("status", "draft");
    await db().from("leads").update({ quote_doc_id: null }).eq("id", lead.id);
  }
  const { draftQuote } = await import("@/lib/lead-flow-jobs");
  const id = await draftQuote(lead.id).catch(() => null);
  done(page, id ? "Draft quote ready for approval." : "No draft: add your price list first.");
}

/** Price list: add, change or remove a line. */
export async function savePriceItem(f: FormData) {
  const c = await clientFromForm(f);
  const page = `/crm/${c.dashboard_token}/flow/prices`;
  const id = str(f, "id");
  if (f.get("remove") === "1" && /^[0-9a-f-]{36}$/.test(id)) {
    await db().from("price_items").update({ active: false }).eq("id", id).eq("client_id", c.id);
    revalidatePath(page);
    redirect(`${page}?ok=Removed.`);
  }
  const label = str(f, "label").slice(0, 120);
  const pounds = Number(str(f, "price").replace(/[£,\s]/g, ""));
  if (!label || !Number.isFinite(pounds) || pounds < 0) redirect(`${page}?err=${encodeURIComponent("Add a name and a price.")}`);
  const row = {
    client_id: c.id,
    label,
    unit: ["each", "m²", "visit", "job", "hour", "metre"].includes(str(f, "unit")) ? str(f, "unit") : "each",
    price_pence: Math.round(pounds * 100),
    keywords: str(f, "keywords").split(",").map((k) => k.trim().toLowerCase()).filter(Boolean).slice(0, 20),
    always: f.get("always") === "on",
    sort: Number(str(f, "sort")) || 0,
  };
  if (/^[0-9a-f-]{36}$/.test(id)) await db().from("price_items").update(row).eq("id", id).eq("client_id", c.id);
  else await db().from("price_items").insert(row);
  revalidatePath(page);
  redirect(`${page}?ok=Saved.`);
}
