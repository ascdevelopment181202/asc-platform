import "server-only";
import { randomBytes } from "node:crypto";
import { db, type Client } from "./supabase";
import { env, ASSETS_BUCKET } from "./env";
import { clientLabel, claimOnce, releaseOnce } from "./clients";
import { normalizePhone, isTextable } from "./phone";
import { createJob, sendSms, upsertContact } from "./sms";
import { pingOwner } from "./owner-ping";
import { docLink, zonedToUtc, type Doc } from "./crm";
import { AiUnavailable, claudeJson, MODELS } from "./seo/ai";
import {
  cleanQuotePick, crmFlowLink, event, flowConfig, followUpAction, followUpMessage, lostWhyMessage, messageCustomer, quoteTotals, ruleQuote,
  type Lead, type LeadFlowConfig, type PriceItem, type QuoteLine,
} from "./lead-flow";

// Lead flow weeks 2 and 3: draft quotes, Monday approval, follow-ups, booking, the technician job and invoicing.

export async function priceItems(clientId: string): Promise<PriceItem[]> {
  const { data } = await db().from("price_items").select("id, label, unit, price_pence, keywords, always").eq("client_id", clientId).eq("active", true).order("sort").returns<PriceItem[]>();
  return data ?? [];
}

const loadLead = async (id: string) => (await db().from("leads").select("*").eq("id", id).maybeSingle<Lead>()).data;
const loadClient = async (id: string) => (await db().from("clients").select("*").eq("id", id).maybeSingle<Client>()).data;

/** Quotes and invoices need a CRM contact. Email-only leads get one keyed on their address. */
async function ensureContact(c: Client, l: Lead): Promise<string> {
  if (l.contact_id) return l.contact_id;
  const e164 = normalizePhone(l.phone, c.country === "US" ? "US" : "GB");
  const key = e164 || (l.email ? `mail:${l.email.toLowerCase()}` : `lead:${l.id}`);
  const contact = await upsertContact(c.id, key, l.name);
  await db().from("contacts").update({ email: l.email || undefined, stage: "new" }).eq("id", contact.id);
  await db().from("leads").update({ contact_id: contact.id }).eq("id", l.id);
  return contact.id;
}

async function nextNumber(clientId: string, kind: "quote" | "invoice") {
  const { data } = await db().from("documents").select("number").eq("client_id", clientId).eq("kind", kind).order("number", { ascending: false }).limit(1).maybeSingle<{ number: number }>();
  return (data?.number ?? 0) + 1;
}

/** Claude picks lines and quantities from the price list (prices always come from the list). Rules if Claude isn't available. */
async function pickLines(c: Client, cfg: LeadFlowConfig, l: Lead, items: PriceItem[]): Promise<{ lines: QuoteLine[]; by: string }> {
  try {
    const raw = await claudeJson<Record<string, unknown>>({
      clientId: c.id,
      purpose: "lead-quote",
      model: MODELS.quick,
      maxTokens: 800,
      system: `You draft quotes for ${clientLabel(c)}. ${cfg.businessContext} You only use items from the price list and never invent prices. If a quantity isn't stated, use your best reading of the enquiry, or 1.`,
      user: `ENQUIRY:\n${(l.message ?? "").slice(0, 4000)}\n\nSurface: ${l.surface || "-"} · Sizes: ${l.sizes || "-"}\n\nPRICE LIST (id | item | unit):\n${items.map((i) => `${i.id} | ${i.label} | per ${i.unit}`).join("\n")}\n\n{"lines":[{"id":"","quantity":1}]}`,
    });
    const lines = cleanQuotePick(raw, items);
    if (lines) return { lines, by: "Claude" };
  } catch (err) {
    if (!(err instanceof AiUnavailable)) console.error("Quote pick failed", c.id, err instanceof Error ? err.message : err);
  }
  return { lines: ruleQuote(`${l.message ?? ""} ${l.surface ?? ""} ${l.sizes ?? ""}`, items), by: "the price list rules" };
}

/** A draft quote for a lead that's ready, waiting for Monday approval. */
export async function draftQuote(leadId: string): Promise<string | null> {
  const l = await loadLead(leadId);
  if (!l || l.quote_doc_id) return l?.quote_doc_id ?? null;
  const c = await loadClient(l.client_id);
  if (!c) return null;
  const cfg = await flowConfig(c.id);
  const items = await priceItems(c.id);
  if (!items.length) {
    await event(l, "error", "No price list yet, so no draft quote. Add prices in Lead flow > Price list.");
    return null;
  }
  const { lines, by } = await pickLines(c, cfg, l, items);
  const contactId = await ensureContact(c, l);
  const t = quoteTotals(lines, cfg.vatPercent);
  const { data: doc, error } = await db()
    .from("documents")
    .insert({ client_id: c.id, contact_id: contactId, kind: "quote", number: await nextNumber(c.id, "quote"), items: lines, vat_percent: cfg.vatPercent, subtotal_pence: t.subtotal, total_pence: t.total, currency: c.country === "US" ? "USD" : "GBP", notes: l.summary })
    .select("id")
    .single<{ id: string }>();
  if (error || !doc) throw new Error(error?.message ?? "Couldn't save the draft");
  await db().from("leads").update({ quote_doc_id: doc.id, updated_at: new Date().toISOString() }).eq("id", l.id);
  await event(l, "quote", `Draft quote made by ${by}: £${(t.subtotal / 100).toFixed(2)} + VAT, waiting for approval`);
  return doc.id;
}

/** Monday approval: each quote with its (possibly edited) quantities goes out with a link to accept it. */
export async function sendQuotes(c: Client, picks: { leadId: string; quantities?: number[] }[]): Promise<{ sent: number; failed: string[] }> {
  const cfg = await flowConfig(c.id);
  let sent = 0;
  const failed: string[] = [];
  for (const p of picks) {
    const l = await loadLead(p.leadId);
    if (!l || l.client_id !== c.id || l.stage !== "ready_to_quote" || !l.quote_doc_id) continue;
    const { data: doc } = await db().from("documents").select("*").eq("id", l.quote_doc_id).maybeSingle<Doc>();
    if (!doc || doc.status !== "draft") continue;
    const lines = doc.items.map((it, i) => ({ ...it, quantity: p.quantities?.[i] ?? it.quantity })).filter((it) => it.quantity > 0);
    const t = quoteTotals(lines, Number(doc.vat_percent));
    const now = new Date().toISOString();
    await db().from("documents").update({ items: lines, subtotal_pence: t.subtotal, total_pence: t.total, status: "sent", sent_at: now }).eq("id", doc.id);
    const link = docLink(doc, env.appUrl);
    const money = `£${(t.subtotal / 100).toFixed(2)} + VAT`;
    const first = l.name?.split(/\s+/)[0] || "there";
    const how = await messageCustomer(c, cfg, l, {
      subject: `Your quote from ${clientLabel(c)}`,
      email: `Hi ${first},\n\nHere's your quote from ${clientLabel(c)}: ${money}.\n\nYou can view it and accept it here: ${link}\n\nWhat do you think? Any questions, just reply.\n\nThanks,\n${cfg.signOff || clientLabel(c)}`,
      text: `Hi ${first}, here's your quote from ${clientLabel(c)}: ${money}. View and accept it here: ${link} What do you think?`,
    });
    if (!how) failed.push(l.name || l.email || l.id);
    await db().from("leads").update({ stage: "quoted", stage_changed_at: now, quoted_at: now, followup_count: 0, updated_at: now }).eq("id", l.id);
    if (l.contact_id) await db().from("contacts").update({ stage: "quoted", stage_changed_at: now }).eq("id", l.contact_id);
    await event(l, "quote", `Approved and sent${how ? ` by ${how}` : " (couldn't reach the customer)"}: ${money}`);
    sent++;
  }
  return { sent, failed };
}

/** The customer accepted on the quote page: Won, ready to book. */
export async function quoteAccepted(docId: string) {
  const { data: l } = await db().from("leads").select("*").eq("quote_doc_id", docId).maybeSingle<Lead>();
  if (!l || l.stage !== "quoted") return;
  const c = await loadClient(l.client_id);
  if (!c) return;
  const now = new Date().toISOString();
  await db().from("leads").update({ stage: "won", stage_changed_at: now, won_at: now, updated_at: now }).eq("id", l.id);
  await event(l, "stage", "Customer accepted the quote online. Won, ready to book.");
  await pingOwner(c, { title: `Quote accepted: ${l.name || "a customer"}`, body: `${l.summary || "Quote"} · ready to book in the diary.`, url: crmFlowLink(c, l.id) });
}

export async function quoteDeclined(docId: string, reason: string) {
  const { data: l } = await db().from("leads").select("*").eq("quote_doc_id", docId).maybeSingle<Lead>();
  if (!l || !["quoted", "ready_to_quote"].includes(l.stage)) return;
  const c = await loadClient(l.client_id);
  const now = new Date().toISOString();
  await db().from("leads").update({ stage: "lost", stage_changed_at: now, lost_reason: reason, updated_at: now }).eq("id", l.id);
  await event(l, "stage", `Customer declined the quote online: ${reason}`);
  if (c) await pingOwner(c, { title: `Quote declined: ${l.name || "a customer"}`, body: `Reason: ${reason}`, url: crmFlowLink(c, l.id) });
}

/** At the sweep hour: follow-ups on days 1, 3, 7 and 21, and lost on day 30 with a "what stopped it?" message. */
export async function sweepQuotes(c: Client, cfg: LeadFlowConfig, now = new Date()): Promise<string[]> {
  const log: string[] = [];
  const { data } = await db().from("leads").select("*").eq("client_id", c.id).eq("stage", "quoted").limit(300).returns<Lead[]>();
  for (const l of data ?? []) {
    const act = followUpAction(l, now);
    if (!act) continue;
    const key = act.kind === "followup" ? `lead:${l.id}:fu${act.n}` : `lead:${l.id}:lost30`;
    if (!(await claimOnce(c.id, key))) continue;
    try {
      const { data: doc } = l.quote_doc_id ? await db().from("documents").select("public_token, status").eq("id", l.quote_doc_id).maybeSingle<Pick<Doc, "public_token" | "status">>() : { data: null };
      if (doc?.status === "accepted") { await quoteAccepted(l.quote_doc_id!); continue; }
      const link = doc ? docLink(doc, env.appUrl) : env.appUrl;
      const iso = now.toISOString();
      if (act.kind === "followup") {
        const how = await messageCustomer(c, cfg, l, {
          subject: `Re: your quote from ${clientLabel(c)}`,
          email: followUpMessage({ name: l.name, business: clientLabel(c), signOff: cfg.signOff, day: act.day, link, channel: "email" }),
          text: followUpMessage({ name: l.name, business: clientLabel(c), signOff: cfg.signOff, day: act.day, link, channel: "text" }),
        });
        await db().from("leads").update({ followup_count: act.n, last_followup_at: iso, updated_at: iso }).eq("id", l.id);
        await event(l, "chase", `Day ${act.day} quote follow-up ${how ? `sent by ${how}` : "due, but there was no way to message them"}`);
        log.push(`${clientLabel(c)}: day ${act.day} follow-up for ${l.name ?? l.id}`);
      } else {
        await messageCustomer(c, cfg, l, {
          subject: `Re: your quote from ${clientLabel(c)}`,
          email: lostWhyMessage({ name: l.name, business: clientLabel(c), signOff: cfg.signOff, channel: "email" }),
          text: lostWhyMessage({ name: l.name, business: clientLabel(c), signOff: cfg.signOff, channel: "text" }),
        });
        await db().from("leads").update({ stage: "lost", stage_changed_at: iso, lost_reason: "No reply after 30 days", followup_count: 5, updated_at: iso }).eq("id", l.id);
        if (l.contact_id) await db().from("contacts").update({ stage: "lost", stage_changed_at: iso }).eq("id", l.contact_id);
        await event(l, "stage", "No reply 30 days after the quote. Marked lost and asked why.");
        log.push(`${clientLabel(c)}: ${l.name ?? l.id} lost after 30 days`);
      }
    } catch (err) {
      await releaseOnce(c.id, key);
      log.push(`${clientLabel(c)}: follow-up failed for ${l.id}: ${err instanceof Error ? err.message : err}`);
    }
  }
  return log;
}

const jobLink = (token: string) => `${env.appUrl}/j/${token}`;

/** Paul or Jade books a won job: a diary entry, a confirmation to the customer and the job link to the technician. */
export async function bookJob(c: Client, leadId: string, ymd: string, hm: string, techName: string): Promise<{ ok: boolean; error?: string }> {
  const l = await loadLead(leadId);
  if (!l || l.client_id !== c.id) return { ok: false, error: "Lead not found" };
  if (!["won", "booked"].includes(l.stage)) return { ok: false, error: "Only won jobs can be booked" };
  const cfg = await flowConfig(c.id);
  const tz = c.timezone || "Europe/London";
  const start = zonedToUtc(ymd, hm, tz);
  if (Number.isNaN(start.getTime())) return { ok: false, error: "Pick a date and time" };
  const end = new Date(start.getTime() + 2 * 3600_000);
  const contactId = await ensureContact(c, l);
  const address = [l.address, l.postcode].filter(Boolean).join(", ") || null;
  const { data: appt, error } = await db().from("appointments").insert({ client_id: c.id, contact_id: contactId, title: `${l.summary || "Job"} · ${techName}`, starts_at: start.toISOString(), ends_at: end.toISOString(), address, notes: l.summary, status: "booked", source: "app" }).select("id").single<{ id: string }>();
  if (error || !appt) return { ok: false, error: error?.message ?? "Couldn't save the booking" };
  const token = l.job_token || randomBytes(12).toString("hex");
  const now = new Date().toISOString();
  await db().from("leads").update({ stage: "booked", stage_changed_at: now, appointment_id: appt.id, tech_name: techName, job_token: token, updated_at: now }).eq("id", l.id);
  if (l.contact_id) await db().from("contacts").update({ stage: "booked", stage_changed_at: now }).eq("id", l.contact_id);
  const when = start.toLocaleString("en-GB", { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit", timeZone: tz });
  await messageCustomer(c, cfg, { ...l, contact_id: contactId }, {
    subject: `You're booked in with ${clientLabel(c)}`,
    email: `Hi ${l.name?.split(/\s+/)[0] || "there"},\n\nYou're booked in for ${when}. ${techName} will be with you. We'll send a reminder the day before.\n\nThanks,\n${cfg.signOff || clientLabel(c)}`,
    text: `You're booked in with ${clientLabel(c)}: ${when}. ${techName} will be with you. We'll remind you the day before.`,
  });
  const tech = cfg.technicians.find((t) => t.name === techName);
  const mobile = normalizePhone(tech?.mobile, c.country === "US" ? "US" : "GB");
  let techSent = false;
  if (mobile && isTextable(mobile, c.country === "US" ? "US" : "GB") && c.twilio_number) {
    techSent = (await sendSms({ client: c, to: mobile, body: `New job ${when}: ${l.name || "customer"}, ${address || "address on the sheet"}. Job sheet: ${jobLink(token)}`, kind: "owner_forward" })).ok;
  }
  await event(l, "stage", `Booked for ${when} with ${techName}. ${techSent ? "Job link texted to him." : "Job link ready to share."}`);
  return { ok: true };
}

export async function leadByJobToken(token: string): Promise<Lead | null> {
  if (!/^[0-9a-f]{24}$/.test(token)) return null;
  return (await db().from("leads").select("*").eq("job_token", token).maybeSingle<Lead>()).data;
}

/** Before/after photos from the technician's phone. */
export async function addJobPhoto(token: string, kind: "before" | "after", file: File): Promise<{ ok: boolean; error?: string }> {
  const l = await leadByJobToken(token);
  if (!l || l.stage !== "booked") return { ok: false, error: "This job is closed" };
  if (!/^image\/(jpeg|png|webp|heic)$/.test(file.type) || file.size > 8_000_000) return { ok: false, error: "Send a photo under 8 MB" };
  const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : file.type === "image/heic" ? "heic" : "jpg";
  const path = `jobs/${l.client_id}/${l.id}/${kind}-${Date.now()}.${ext}`;
  const { error } = await db().storage.from(ASSETS_BUCKET).upload(path, Buffer.from(await file.arrayBuffer()), { contentType: file.type });
  if (error) return { ok: false, error: "Upload failed, try again" };
  await db().from("leads").update({ job_photos: [...(l.job_photos ?? []), { path, kind }].slice(-30), updated_at: new Date().toISOString() }).eq("id", l.id);
  await event(l, "note", `${l.tech_name ?? "Technician"} added a ${kind} photo`);
  return { ok: true };
}

/** Signature (PNG data URL from the canvas) and notes, then the job is done: Paul pinged, Jade gets an invoice task. */
export async function completeJob(token: string, signature: string, issues: string): Promise<{ ok: boolean; error?: string }> {
  const l = await leadByJobToken(token);
  if (!l || l.stage !== "booked") return { ok: false, error: "This job is already closed" };
  const m = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(signature.slice(0, 600_000));
  if (!m) return { ok: false, error: "Ask the customer to sign first" };
  if (!(l.job_photos ?? []).some((p) => p.kind === "after")) return { ok: false, error: "Add an after photo first" };
  const c = await loadClient(l.client_id);
  if (!c) return { ok: false, error: "Not found" };
  const path = `jobs/${l.client_id}/${l.id}/signature.png`;
  await db().storage.from(ASSETS_BUCKET).upload(path, Buffer.from(m[1], "base64"), { contentType: "image/png", upsert: true });
  const now = new Date().toISOString();
  await db().from("leads").update({ stage: "done", stage_changed_at: now, signature_path: path, job_issues: issues.slice(0, 2000) || null, job_done_at: now, updated_at: now }).eq("id", l.id);
  if (l.appointment_id) await db().from("appointments").update({ status: "done" }).eq("id", l.appointment_id);
  const cfg = await flowConfig(c.id);
  await db().from("contact_tasks").insert({ client_id: c.id, contact_id: l.contact_id, title: `${cfg.officeName === "the office" ? "Check and invoice" : `${cfg.officeName}: check and invoice`} ${l.name || "job"}`, due_at: now });
  await event(l, "stage", `${l.tech_name ?? "Technician"} completed the job and the customer signed${issues ? `. Issues: ${issues.slice(0, 200)}` : ""}`);
  await pingOwner(c, { title: `Job done: ${l.name || "a customer"}`, body: `${l.tech_name ?? "The technician"} has finished and the customer signed.${issues ? ` Issue noted: ${issues.slice(0, 120)}` : ""}`, url: crmFlowLink(c, l.id) });
  return { ok: true };
}

/** Jade's one click: an invoice from the accepted quote, sent with a link, then the review request. */
export async function invoiceJob(c: Client, leadId: string): Promise<{ ok: boolean; error?: string }> {
  const l = await loadLead(leadId);
  if (!l || l.client_id !== c.id || l.stage !== "done") return { ok: false, error: "Only finished jobs can be invoiced" };
  if (l.invoice_doc_id) return { ok: false, error: "Already invoiced" };
  const { data: quote } = l.quote_doc_id ? await db().from("documents").select("*").eq("id", l.quote_doc_id).maybeSingle<Doc>() : { data: null };
  if (!quote) return { ok: false, error: "No quote to invoice from" };
  const cfg = await flowConfig(c.id);
  const due = new Date(Date.now() + 14 * 86400_000).toISOString().slice(0, 10);
  const { data: inv, error } = await db()
    .from("documents")
    .insert({ client_id: c.id, contact_id: quote.contact_id, kind: "invoice", number: await nextNumber(c.id, "invoice"), items: quote.items, vat_percent: quote.vat_percent, subtotal_pence: quote.subtotal_pence, total_pence: quote.total_pence, currency: quote.currency, notes: quote.notes, due_date: due, status: "sent", sent_at: new Date().toISOString() })
    .select("*")
    .single<Doc>();
  if (error || !inv) return { ok: false, error: error?.message ?? "Couldn't make the invoice" };
  const link = docLink(inv, env.appUrl);
  const money = `£${(inv.total_pence / 100).toFixed(2)}`;
  await messageCustomer(c, cfg, l, {
    subject: `Your invoice from ${clientLabel(c)}`,
    email: `Hi ${l.name?.split(/\s+/)[0] || "there"},\n\nThanks for choosing ${clientLabel(c)}. Your invoice for ${money} is here: ${link}\n\nThanks,\n${cfg.signOff || clientLabel(c)}`,
    text: `Thanks for choosing ${clientLabel(c)}. Your invoice for ${money}: ${link}`,
  });
  const now = new Date().toISOString();
  await db().from("leads").update({ invoice_doc_id: inv.id, invoiced_at: now, updated_at: now }).eq("id", l.id);
  await event(l, "quote", `Invoice #${inv.number} sent: ${money}`);
  // Review request through the existing autopilot (texts need a mobile; it skips anyone asked in the last 180 days).
  const { data: contact } = await db().from("contacts").select("phone, name, email").eq("id", quote.contact_id).maybeSingle<{ phone: string; name: string | null; email: string | null }>();
  if (contact && /^\+/.test(contact.phone)) {
    const r = await createJob(c, { phone: contact.phone, name: contact.name, email: contact.email, source: "dashboard", label: quote.items[0]?.description ?? null });
    await event(l, "note", r.ok ? "Review request queued" : "Review request not sent (asked recently or no mobile)");
  }
  return { ok: true };
}
