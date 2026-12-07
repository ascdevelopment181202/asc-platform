"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/supabase";
import { createJob, firstSendLabel, reviewSettings, type Stage } from "@/lib/sms";
import { parseMoney, setStage, STAGES } from "@/lib/crm";
import { dueFrom } from "@/lib/tasks";
import { clientFromForm, loadContact } from "../../m/[token]/data";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const go = (path: string, msg?: string, type: "ok" | "err" = "ok"): never => redirect(msg ? `${path}${path.includes("?") ? "&" : "?"}${type}=${encodeURIComponent(msg)}` : path);
const tagsFrom = (raw: string) => [...new Set(raw.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean))].slice(0, 10);

async function contactFrom(f: FormData) {
  const c = await clientFromForm(f);
  const contact = await loadContact(c.id, str(f, "contactId"));
  if (!contact) throw new Error("Customer not found");
  return { c, contact, page: `/crm/${c.dashboard_token}/c/${contact.id}` };
}

export async function saveDetails(f: FormData) {
  const { contact, page } = await contactFrom(f);
  const value = str(f, "job_value");
  await db().from("contacts").update({ name: str(f, "name") || null, email: str(f, "email") || null, address: str(f, "address") || null, tags: tagsFrom(str(f, "tags")), job_value_pence: value ? parseMoney(value) : null }).eq("id", contact.id);
  revalidatePath(page);
  go(page, "Saved.");
}

export async function moveStage(f: FormData) {
  const { c, contact, page } = await contactFrom(f);
  const stage = str(f, "stage") as Stage;
  if (!STAGES.some((s) => s.key === stage)) throw new Error("Unknown stage");
  await setStage(contact, stage, { manual: true });
  revalidatePath(page);
  // Same rule as the phone app: "Job done" asks for a review, at most once per customer every 180 days.
  if (stage === "done" && contact.stage !== "done" && reviewSettings(c).onStage) {
    const result = await createJob(c, { phone: contact.phone, name: contact.name, source: "dashboard" });
    if (result.ok) go(page, `Moved to Job done. Review request goes out ${firstSendLabel(c)}.`);
  }
  go(page, `Moved to ${STAGES.find((s) => s.key === stage)!.label}.`);
}

export async function writeNote(f: FormData) {
  const { c, contact, page } = await contactFrom(f);
  const body = str(f, "body").slice(0, 2000);
  if (body) await db().from("contact_notes").insert({ client_id: c.id, contact_id: contact.id, body });
  revalidatePath(page);
  go(page, body ? "Note saved." : undefined);
}

export async function newTask(f: FormData) {
  const c = await clientFromForm(f);
  const token = c.dashboard_token;
  let contactId: string | null = str(f, "contactId") || null;
  if (contactId && !(await loadContact(c.id, contactId))) contactId = null;
  const back = str(f, "back").startsWith(`/crm/${token}`) ? str(f, "back") : `/crm/${token}/tasks`;
  const title = str(f, "title").slice(0, 200);
  if (!title) go(back, "Say what needs doing.", "err");
  const due = dueFrom(str(f, "when") || "tomorrow", str(f, "date"), str(f, "time"), c.timezone || "Europe/London");
  await db().from("contact_tasks").insert({ client_id: c.id, contact_id: contactId, title, due_at: due.toISOString() });
  revalidatePath(back);
  go(back, "Task added. We'll remind you when it's due.");
}

export async function tickTask(f: FormData) {
  const c = await clientFromForm(f);
  const token = c.dashboard_token;
  const back = str(f, "back").startsWith(`/crm/${token}`) ? str(f, "back") : `/crm/${token}/tasks`;
  await db().from("contact_tasks").update({ done_at: new Date().toISOString() }).eq("client_id", c.id).eq("id", str(f, "taskId"));
  revalidatePath(back);
  go(back, "Done.");
}

/** Stage change from the board or the leads list, without leaving the page. Same review rule as moveStage. */
export async function quickStage(f: FormData): Promise<{ ok: boolean; message: string }> {
  try {
    const { c, contact } = await contactFrom(f);
    const stage = str(f, "stage") as Stage;
    if (!STAGES.some((s) => s.key === stage)) return { ok: false, message: "Unknown stage" };
    if (contact.stage === stage) return { ok: true, message: "" };
    await setStage(contact, stage, { manual: true });
    revalidatePath(`/crm/${c.dashboard_token}`);
    const label = STAGES.find((s) => s.key === stage)!.label;
    if (stage === "done" && contact.stage !== "done" && reviewSettings(c).onStage) {
      const result = await createJob(c, { phone: contact.phone, name: contact.name, source: "dashboard" });
      if (result.ok) return { ok: true, message: `Moved to ${label}. Review request goes out ${firstSendLabel(c)}.` };
    }
    return { ok: true, message: `Moved to ${label}.` };
  } catch {
    return { ok: false, message: "Couldn't move that one. Refresh and try again." };
  }
}
