import "server-only";
import { db, type Client } from "./supabase";
import { env } from "./env";
import { sendEmail } from "./email";
import { sendSms } from "./sms";
import { pingOwner, twilioPost } from "./owner-ping";
import { replySocial } from "./social-reply";
import { normalizePhone, isTextable } from "./phone";
import { clientLabel, claimOnce, releaseOnce } from "./clients";
import { leadWhatsAppConfig } from "./lead-whatsapp-config";
import { AiUnavailable, claudeJson, MODELS } from "./seo/ai";
import { getSettings } from "./seo/store";
import {
  appendMessage, chaseMessage, reasonFromReply, cleanAiRead, firstMessage, leadFlowConfig, localHour, mergeMissing, ownerAlert, pickBrochure, ruleCheck, stageFor, sweepAction,
  ASK_FOR, CHANNEL_LABEL, DETAILS, type AiRead, type Brochure, type Detail, type LeadChannel, type LeadFlowConfig, type LeadStage,
} from "./lead-flow-pure";

export * from "./lead-flow-pure";

export type Lead = {
  id: string;
  client_id: string;
  contact_id: string | null;
  enquiry_id: string | null;
  channel: LeadChannel;
  source_ref: string | null;
  stage: LeadStage;
  stage_changed_at: string;
  name: string | null;
  phone: string | null;
  email: string | null;
  postcode: string | null;
  address: string | null;
  industry: string | null;
  surface: string | null;
  sizes: string | null;
  summary: string | null;
  message: string | null;
  photos: string[];
  photo_count: number;
  missing: Detail[];
  checked_at: string | null;
  check_attempts: number;
  check_result: AiRead | null;
  check_error: string | null;
  brochure_key: string | null;
  brochure_sent_at: string | null;
  info_requested_at: string | null;
  chase_count: number;
  last_chased_at: string | null;
  handed_off_at: string | null;
  created_at: string;
  updated_at: string;
  quote_doc_id: string | null;
  quoted_at: string | null;
  followup_count: number;
  last_followup_at: string | null;
  lost_reason: string | null;
  won_at: string | null;
  appointment_id: string | null;
  tech_name: string | null;
  job_token: string | null;
  job_photos: { path: string; kind: "before" | "after" }[];
  job_issues: string | null;
  signature_path: string | null;
  job_done_at: string | null;
  invoice_doc_id: string | null;
  invoiced_at: string | null;
};

/** The client's lead flow settings. Off unless switched on in admin. */
export async function flowConfig(clientId: string): Promise<LeadFlowConfig> {
  const s = await getSettings(clientId).catch(() => null);
  return leadFlowConfig(s?.config ?? null);
}

export const event = (l: Pick<Lead, "id" | "client_id">, kind: string, body?: string | null) =>
  db().from("lead_events").insert({ lead_id: l.id, client_id: l.client_id, kind, body: body?.slice(0, 2000) ?? null }).then(undefined, () => null);

export const crmFlowLink = (c: Client, leadId?: string) => `${env.appUrl}/crm/${c.dashboard_token}/flow${leadId ? `?lead=${leadId}` : ""}`;

export type IntakeInput = {
  client: Client;
  channel: LeadChannel;
  sourceRef: string;
  name?: string | null;
  phone?: string | null;
  email?: string | null;
  postcode?: string | null;
  message?: string | null;
  photos?: string[];
  photoCount?: number;
  contactId?: string | null;
  enquiryId?: string | null;
};

/** An open lead for this person (same CRM contact or same email) that's still waiting on info. */
async function openLeadFor(clientId: string, contactId: string | null | undefined, email: string | null | undefined): Promise<Lead | null> {
  const since = new Date(Date.now() - 45 * 86400_000).toISOString();
  if (contactId) {
    const { data } = await db().from("leads").select("*").eq("client_id", clientId).eq("contact_id", contactId).in("stage", ["new", "needs_info"]).gte("created_at", since).order("created_at", { ascending: false }).limit(1).maybeSingle<Lead>();
    if (data) return data;
  }
  if (email) {
    const { data } = await db().from("leads").select("*").eq("client_id", clientId).ilike("email", email).in("stage", ["new", "needs_info"]).gte("created_at", since).order("created_at", { ascending: false }).limit(1).maybeSingle<Lead>();
    if (data) return data;
  }
  return null;
}

/**
 * A new enquiry from any channel. If this person already has a lead waiting on info, what they sent is
 * added to it and it's checked again; otherwise a new lead is made, the brochure goes out, Claude checks
 * it and the owner is pinged. Never throws: a failure here must never lose the enquiry itself.
 */
export async function intakeLead(i: IntakeInput): Promise<string | null> {
  try {
    const cfg = await flowConfig(i.client.id);
    if (!cfg.enabled) return null;
    const email = i.email?.trim().toLowerCase() || null;
    const phone = normalizePhone(i.phone, i.client.country) || i.phone?.trim() || null;
    const label = CHANNEL_LABEL[i.channel];

    const open = await openLeadFor(i.client.id, i.contactId, email);
    if (open) {
      await addToLead(open, { text: i.message ?? "", photos: i.photos ?? [], photoCount: i.photoCount ?? i.photos?.length ?? 0, label, patch: { postcode: open.postcode || i.postcode || null, phone: open.phone || phone, email: open.email || email } });
      return open.id;
    }

    const { data: lead, error } = await db()
      .from("leads")
      .insert({
        client_id: i.client.id,
        contact_id: i.contactId ?? null,
        enquiry_id: i.enquiryId ?? null,
        channel: i.channel,
        source_ref: i.sourceRef,
        name: i.name?.trim() || null,
        phone,
        email,
        postcode: i.postcode?.trim() || null,
        message: appendMessage(null, i.message ?? "", label),
        photos: i.photos ?? [],
        photo_count: i.photoCount ?? i.photos?.length ?? 0,
      })
      .select("*")
      .single<Lead>();
    if (error || !lead) {
      if (error?.code !== "23505") console.error("Lead insert failed", i.client.id, error?.message);
      return null; // 23505: this enquiry already has a lead (a retry)
    }
    await event(lead, "created", `${label}${i.message ? `: ${i.message.slice(0, 300)}` : ""}`);
    await checkLead(lead.id, "first");
    return lead.id;
  } catch (err) {
    console.error("Lead intake failed", i.client.id, err instanceof Error ? err.message : err);
    return null;
  }
}

/**
 * A customer wrote again (text, WhatsApp, Facebook, email). If they have a lead waiting on info, it's
 * added and re-checked. With createIfNew, a first message from someone new starts a lead.
 */
export async function customerMessage(p: { client: Client; channel: LeadChannel; sourceRef: string; contactId?: string | null; email?: string | null; name?: string | null; phone?: string | null; text: string; photoCount?: number; photos?: string[]; createIfNew?: boolean }): Promise<void> {
  try {
    const cfg = await flowConfig(p.client.id);
    if (!cfg.enabled) return;
    const open = await openLeadFor(p.client.id, p.contactId, p.email?.toLowerCase());
    if (open) {
      await addToLead(open, { text: p.text, photos: p.photos ?? [], photoCount: p.photoCount ?? p.photos?.length ?? 0, label: `Reply by ${CHANNEL_LABEL[p.channel].toLowerCase()}` });
      return;
    }
    // A reply to "what stopped it going ahead?" fills in the real lost reason.
    if (p.contactId || p.email) {
      const since = new Date(Date.now() - 21 * 86400_000).toISOString();
      let q = db().from("leads").select("*").eq("client_id", p.client.id).eq("stage", "lost").eq("lost_reason", "No reply after 30 days").gte("stage_changed_at", since);
      q = p.contactId ? q.eq("contact_id", p.contactId) : q.ilike("email", p.email!);
      const { data: lost } = await q.limit(1).maybeSingle<Lead>();
      const reason = lost ? reasonFromReply(p.text) : null;
      if (lost && reason) {
        await db().from("leads").update({ lost_reason: reason, updated_at: new Date().toISOString() }).eq("id", lost.id);
        await event(lost, "stage", `Customer said why it didn't go ahead: ${reason}`);
        return;
      }
    }
    if (p.createIfNew) {
      await intakeLead({ client: p.client, channel: p.channel, sourceRef: p.sourceRef, name: p.name, phone: p.phone, email: p.email, message: p.text, photos: p.photos, photoCount: p.photoCount, contactId: p.contactId });
    }
  } catch (err) {
    console.error("Lead reply handling failed", p.client.id, err instanceof Error ? err.message : err);
  }
}

async function addToLead(l: Lead, add: { text: string; photos: string[]; photoCount: number; label: string; patch?: Partial<Lead> }) {
  await db()
    .from("leads")
    .update({
      ...(add.patch ?? {}),
      message: appendMessage(l.message, add.text, add.label),
      photos: [...l.photos, ...add.photos].slice(0, 20),
      photo_count: l.photo_count + add.photoCount,
      updated_at: new Date().toISOString(),
    })
    .eq("id", l.id);
  await event(l, "inbound", `${add.label}: ${add.text.slice(0, 500) || "(no text)"}${add.photoCount ? ` · ${add.photoCount} photo${add.photoCount === 1 ? "" : "s"}` : ""}`);
  await checkLead(l.id, "reply");
}

type CheckMode = "first" | "reply" | "retry" | "manual";

/** Claude reads the enquiry for an address, photos, sizes and the surface. */
async function aiRead(c: Client, cfg: LeadFlowConfig, l: Lead): Promise<AiRead | null> {
  const industries = cfg.brochures.map((b) => `${b.key} (${b.label}${b.keywords.length ? `: ${b.keywords.slice(0, 6).join(", ")}` : ""})`).join("; ") || "none set";
  const raw = await claudeJson<Record<string, unknown>>({
    clientId: c.id,
    purpose: "lead-check",
    model: MODELS.quick,
    maxTokens: 900,
    system: `You read new enquiries for ${clientLabel(c)}, a UK repair business. ${cfg.businessContext} You pull out the facts needed to price the job and say what's missing. You never guess: if something isn't stated, leave it empty. Write in plain British English.`,
    user: [
      `ENQUIRY (everything the customer has sent so far, oldest first):\n${(l.message || "(no message)").slice(0, 5000)}`,
      `Name: ${l.name || "-"} · Postcode given: ${l.postcode || "-"} · Photos received: ${l.photo_count}`,
      `Industries we have brochures for: ${industries}`,
      `Details needed to quote: ${cfg.required.map((d) => `${d} (${ASK_FOR[d]})`).join("; ")}`,
      `Return:\n{"industry":"one of the industry keys above, or empty","surface":"what needs repairing, e.g. acrylic bath, or empty","sizes":"quantities or sizes stated, or empty","address":"street address if stated, or empty","postcode":"postcode if stated, or empty","summary":"under 12 words, e.g. 6 hotel shower trays, anti-slip","missing":["only from: ${cfg.required.join(", ")}"],"ask":"if anything is missing: one or two friendly sentences asking only for those things, no greeting, no sign-off, no prices or dates promised; else empty"}`,
    ].join("\n\n"),
  });
  return cleanAiRead(raw, cfg.brochures.map((b) => b.key));
}

/**
 * Checks a lead and moves it on: works out what's missing, picks the brochure, saves the stage, messages
 * the customer when there's something to say, and pings the owner on WhatsApp when it lands or is ready.
 */
export async function checkLead(leadId: string, mode: CheckMode): Promise<void> {
  const { data: l } = await db().from("leads").select("*").eq("id", leadId).maybeSingle<Lead>();
  if (!l) return;
  const { data: c } = await db().from("clients").select("*").eq("id", l.client_id).maybeSingle<Client>();
  if (!c) return;
  const cfg = await flowConfig(c.id);
  if (!cfg.enabled) return;
  if (!["new", "needs_info", "ready_to_quote"].includes(l.stage)) return; // past quoting: a re-check must never move it back

  const rule = ruleCheck({ message: l.message ?? "", postcode: l.postcode, address: l.address, photoCount: l.photo_count, surface: l.surface, sizes: l.sizes }, cfg.required);
  let ai: AiRead | null = null;
  let aiError: string | null = null;
  try {
    ai = await aiRead(c, cfg, l);
    if (!ai) aiError = "Claude's reply couldn't be read";
  } catch (err) {
    aiError = err instanceof AiUnavailable ? err.message : `Claude failed: ${err instanceof Error ? err.message : String(err)}`;
    console.error("Lead check AI step failed", c.id, aiError);
  }

  const missing = mergeMissing(rule, ai, cfg.required);
  const brochure: Brochure | null =
    cfg.brochures.find((b) => b.key === (ai?.industry || l.industry)) ?? pickBrochure(`${l.name ?? ""} ${l.message ?? ""}`, cfg.brochures, cfg.defaultBrochure);
  const was = l.stage;
  const stage = stageFor(missing);
  const now = new Date().toISOString();
  const update: Partial<Lead> = {
    stage,
    missing,
    industry: brochure?.key ?? l.industry,
    surface: l.surface || ai?.surface || null,
    sizes: ai?.sizes || l.sizes,
    address: l.address || ai?.address || null,
    postcode: l.postcode || ai?.postcode || null,
    summary: ai?.summary || l.summary,
    checked_at: now,
    check_attempts: l.check_attempts + 1,
    check_result: ai ?? l.check_result,
    check_error: aiError,
    updated_at: now,
    ...(stage !== was ? { stage_changed_at: now } : {}),
  };
  await db().from("leads").update(update).eq("id", l.id);
  const fresh: Lead = { ...l, ...update } as Lead;
  await event(l, "checked", missing.length ? `Missing: ${missing.join(", ")}${aiError ? ` (rules only: ${aiError})` : ""}` : `Complete${aiError ? ` (rules only: ${aiError})` : ""}`);
  if (stage !== was) await event(l, "stage", `${was} → ${stage}`);
  if (stage === "ready_to_quote" && !l.quote_doc_id) {
    const { draftQuote } = await import("./lead-flow-jobs");
    await draftQuote(l.id).catch((e) => event(l, "error", `Draft quote failed: ${e instanceof Error ? e.message : e}`));
  }

  const firstContact = !l.info_requested_at && !l.brochure_sent_at;
  if (firstContact && (mode === "first" || mode === "retry" || mode === "manual")) {
    const sent = await messageCustomer(c, cfg, fresh, {
      subject: `Your enquiry to ${clientLabel(c)}`,
      email: firstMessage({ name: l.name, business: clientLabel(c), signOff: cfg.signOff, brochure, missing, channel: "email", ask: ai?.ask }),
      text: firstMessage({ name: l.name, business: clientLabel(c), signOff: cfg.signOff, brochure, missing, channel: "text", ask: ai?.ask }),
    });
    if (sent) {
      await db().from("leads").update({ brochure_sent_at: brochure ? now : null, brochure_key: brochure?.key ?? null, info_requested_at: missing.length ? now : null }).eq("id", l.id);
      if (brochure) await event(l, "brochure", `${brochure.label} brochure sent by ${sent}`);
      if (missing.length) await event(l, "asked", `Asked by ${sent} for: ${missing.join(", ")}`);
    }
    const alert = ownerAlert({ name: l.name, channel: l.channel, brochureLabel: brochure?.label ?? null, missing, summary: fresh.summary });
    const ping = await pingOwner(c, { ...alert, url: crmFlowLink(c, l.id) });
    await event(l, "alert", ping.ok ? `Owner alerted by ${ping.channel}` : `Owner alert not sent: ${ping.error ?? "owner pings are off"}`);
    return;
  }

  if (mode === "reply" && was === "needs_info") {
    if (!missing.length) {
      const sent = await messageCustomer(c, cfg, fresh, {
        subject: `Re: your enquiry to ${clientLabel(c)}`,
        email: `Thanks${l.name ? ` ${l.name.split(/\s+/)[0]}` : ""}, that's everything we need. We'll send your quote shortly.\n\nThanks,\n${cfg.signOff || clientLabel(c)}`,
        text: `Thanks, that's everything we need. We'll send your quote shortly. ${cfg.signOff || clientLabel(c)}`,
      });
      if (sent) await event(l, "asked", `Confirmed by ${sent} that we have everything`);
      const ping = await pingOwner(c, { title: `Ready to quote: ${l.name || "a lead"}`, body: [fresh.summary, "They've sent the missing details."].filter(Boolean).join(" · "), url: crmFlowLink(c, l.id) });
      await event(l, "alert", ping.ok ? `Owner alerted by ${ping.channel}` : `Owner alert not sent: ${ping.error ?? "owner pings are off"}`);
    } else if (missing.length < l.missing.length) {
      const still = missing.map((d) => ASK_FOR[d]);
      const sent = await messageCustomer(c, cfg, fresh, {
        subject: `Re: your enquiry to ${clientLabel(c)}`,
        email: `Thanks, that helps. We just need ${still.join(" and ")} and then we can price it.\n\nThanks,\n${cfg.signOff || clientLabel(c)}`,
        text: `Thanks, that helps. We just need ${still.join(" and ")} and then we can price it. ${cfg.signOff || clientLabel(c)}`,
      });
      if (sent) await event(l, "asked", `Asked by ${sent} for the rest: ${missing.join(", ")}`);
    }
  }
}

/**
 * Sends one message to the customer on the best channel: back where they wrote in when we can, else email,
 * else a text. Returns how it went ("email", "text", "WhatsApp", "Facebook") or null if nothing could be sent.
 */
export async function messageCustomer(c: Client, cfg: LeadFlowConfig, l: Lead, m: { subject: string; email: string; text: string }): Promise<string | null> {
  const country = c.country === "US" ? "US" : "GB";
  const e164 = normalizePhone(l.phone, country);
  const tryEmail = async () => {
    if (!l.email) return null;
    try {
      await sendEmail({ to: l.email, subject: m.subject, text: m.email, replyTo: cfg.replyTo ?? c.email ?? env.adminEmail, fromName: clientLabel(c) });
      return "email";
    } catch (err) {
      console.error("Lead email failed", c.id, err instanceof Error ? err.message : err);
      return null;
    }
  };
  const tryText = async () => {
    if (!e164 || !isTextable(e164, country) || !c.twilio_number) return null;
    if (l.contact_id) {
      const { data: ct } = await db().from("contacts").select("opted_out_at").eq("id", l.contact_id).maybeSingle<{ opted_out_at: string | null }>();
      if (ct?.opted_out_at) return null;
    }
    const r = await sendSms({ client: c, to: e164, body: m.text, kind: "lead_info", contactId: l.contact_id });
    return r.ok ? "text" : null;
  };
  const tryWhatsApp = async () => {
    // Free text on WhatsApp is only allowed within 24 hours of their last message; after that it's email or a text.
    if (!e164) return null;
    const { data: lastIn } = await db().from("lead_events").select("created_at").eq("lead_id", l.id).in("kind", ["created", "inbound"]).order("created_at", { ascending: false }).limit(1).maybeSingle<{ created_at: string }>();
    if (!lastIn || Date.now() - new Date(lastIn.created_at).getTime() > 23 * 3600_000) return null;
    const { data: s } = await db().from("seo_settings").select("config").eq("client_id", c.id).maybeSingle<{ config: unknown }>();
    const wa = leadWhatsAppConfig(s?.config);
    try {
      if (wa?.provider === "twilio") {
        await twilioPost(new URLSearchParams({ From: `whatsapp:${wa.from}`, To: `whatsapp:${e164}`, Body: m.text }));
      } else if (wa?.provider === "meta") {
        const token = process.env[wa.tokenEnv];
        if (!token) return null;
        const res = await fetch(`https://graph.facebook.com/v21.0/${wa.phoneNumberId}/messages`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ messaging_product: "whatsapp", to: e164.replace(/^\+/, ""), type: "text", text: { body: m.text } }) });
        if (!res.ok) throw new Error(`Meta ${res.status}`);
      } else return null;
      await db().from("sms_log").insert({ client_id: c.id, contact_id: l.contact_id, to_number: e164, body: m.text, kind: "lead_info", segments: 0, status: "sent", channel: "whatsapp" }).then(undefined, () => null);
      return "WhatsApp";
    } catch (err) {
      console.error("Lead WhatsApp failed", c.id, err instanceof Error ? err.message : err);
      return null;
    }
  };
  const trySocial = async () => {
    if (!l.contact_id) return null;
    const { data: ct } = await db().from("contacts").select("id, phone").eq("id", l.contact_id).maybeSingle<{ id: string; phone: string }>();
    if (!ct || !/^(fb|ig):/.test(ct.phone)) return null;
    const r = await replySocial(c, ct, m.text).catch(() => ({ ok: false as const, error: "failed" }));
    return r.ok ? (l.channel === "instagram" ? "Instagram" : "Facebook") : null;
  };

  const order: (() => Promise<string | null>)[] =
    l.channel === "email" ? [tryEmail, tryText]
    : l.channel === "whatsapp" ? [tryWhatsApp, tryText, tryEmail]
    : l.channel === "messenger" || l.channel === "instagram" ? [trySocial, tryEmail, tryText]
    : l.channel === "text" ? [tryText, tryEmail]
    : [tryEmail, tryText]; // website and phone: email carries the brochure link best, a text if there's no email
  for (const fn of order) {
    const sent = await fn();
    if (sent) return sent;
  }
  await event(l, "error", "Couldn't message the customer: no email, textable mobile or open chat");
  return null;
}

/**
 * Runs hourly from /api/cron/leads. Re-tries checks that failed, and at the client's sweep hour chases
 * leads still waiting on info, then gives the office a call task after the last chase.
 */
export async function sweepClient(c: Client, cfg: LeadFlowConfig, now = new Date()): Promise<string[]> {
  const log: string[] = [];
  const label = clientLabel(c);

  // 1. Leads whose first check didn't finish (a deploy, a timeout). Three tries, ten minutes apart at least.
  const { data: stuck } = await db().from("leads").select("id, check_attempts, created_at").eq("client_id", c.id).eq("stage", "new").lt("check_attempts", 3).lt("created_at", new Date(now.getTime() - 10 * 60_000).toISOString()).limit(20).returns<{ id: string; check_attempts: number; created_at: string }[]>();
  for (const s of stuck ?? []) {
    await checkLead(s.id, "retry").catch((e) => log.push(`retry failed ${s.id}: ${e instanceof Error ? e.message : e}`));
    log.push(`${label}: re-checked ${s.id}`);
  }

  // 2. The morning sweep, once a day at the client's chosen hour.
  if (localHour(c.timezone || "Europe/London", now) !== cfg.sweepHour) return log;
  const { sweepQuotes } = await import("./lead-flow-jobs");
  log.push(...(await sweepQuotes(c, cfg, now).catch((e) => [`${label}: quote sweep failed: ${e instanceof Error ? e.message : e}`])));
  const { data: waiting } = await db().from("leads").select("*").eq("client_id", c.id).eq("stage", "needs_info").is("handed_off_at", null).limit(200).returns<Lead[]>();
  for (const l of waiting ?? []) {
    const act = sweepAction(l, cfg.chaseDays, now);
    if (!act) continue;
    const key = act.kind === "chase" ? `lead:${l.id}:chase${act.n}` : `lead:${l.id}:handoff`;
    if (!(await claimOnce(c.id, key))) continue;
    try {
      if (act.kind === "chase") {
        const missing = (l.missing.length ? l.missing : DETAILS.filter((d) => cfg.required.includes(d))) as Detail[];
        const sent = await messageCustomer(c, cfg, l, {
          subject: `Re: your enquiry to ${label}`,
          email: chaseMessage({ name: l.name, business: label, signOff: cfg.signOff, missing, n: act.n, channel: "email" }),
          text: chaseMessage({ name: l.name, business: label, signOff: cfg.signOff, missing, n: act.n, channel: "text" }),
        });
        await db().from("leads").update({ chase_count: act.n, last_chased_at: now.toISOString(), updated_at: now.toISOString() }).eq("id", l.id);
        await event(l, "chase", sent ? `Chase ${act.n} sent by ${sent}` : `Chase ${act.n} due, but there was no way to message them`);
        log.push(`${label}: chase ${act.n} for ${l.name ?? l.id}`);
      } else {
        const what = l.missing.map((d) => d).join(", ") || "details";
        await db().from("contact_tasks").insert({ client_id: c.id, contact_id: l.contact_id, title: `${cfg.officeName === "the office" ? "Call" : `${cfg.officeName}: call`} ${l.name || l.phone || l.email || "lead"}, still need ${what}`, due_at: now.toISOString() });
        await db().from("leads").update({ handed_off_at: now.toISOString(), updated_at: now.toISOString() }).eq("id", l.id);
        await event(l, "handoff", `No reply after ${l.chase_count} chases. Call task created for ${cfg.officeName}.`);
        log.push(`${label}: handed ${l.name ?? l.id} to ${cfg.officeName}`);
      }
    } catch (err) {
      await releaseOnce(c.id, key);
      log.push(`${label}: sweep failed for ${l.id}: ${err instanceof Error ? err.message : err}`);
    }
  }
  return log;
}
