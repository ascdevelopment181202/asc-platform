import "server-only";
import { env } from "./env";
import { db, type Client } from "./supabase";
import { notifyAdmin, sendEmail } from "./email";
import type { Site } from "./sites";
import { notifyClient } from "./push";
import { normalizePhone, displayPhone, isTextable } from "./phone";
import { ASSETS_BUCKET } from "./env";
import { checkPhoto, leadThanksText } from "./lead-text";
import { sendSms } from "./sms";
import { clientLabel } from "./clients";
import { pushLeadToMonday } from "./monday";
import { clientCapi, sendCapiEvent, userData, type MetaClick } from "./meta-capi";
import { leadWhatsAppConfig, sendLeadWhatsApp } from "./lead-whatsapp";
import { after } from "next/server";
import { flowConfig, intakeLead } from "./lead-flow";

export type EnquiryInput = {
  siteId: string;
  name?: string;
  phone?: string;
  email?: string;
  postcode?: string;
  service?: string;
  message?: string;
  company?: string; // honeypot
  path?: string;
};

const clean = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** Saves a website enquiry and emails it to the business owner and to ASC. */
export async function createEnquiry(input: EnquiryInput): Promise<{ ok: boolean; error?: string }> {
  if (clean(input.company, 200)) return { ok: true }; // bot

  const name = clean(input.name, 120);
  const phone = clean(input.phone, 40);
  const email = clean(input.email, 160);
  const postcode = clean(input.postcode, 20);
  const service = clean(input.service, 120);
  const message = clean(input.message, 2000);
  if (!name) return { ok: false, error: "Please add your name." };
  if (!phone && !email) return { ok: false, error: "Please add a phone number so we can get back to you." };

  const { data: site } = await db().from("sites").select("*").eq("id", clean(input.siteId, 60)).maybeSingle<Site>();
  if (!site) return { ok: false, error: "Something went wrong." };

  const { data: saved, error } = await db().from("enquiries").insert({
    site_id: site.id,
    client_id: site.client_id,
    name,
    phone: phone || null,
    email: email || null,
    postcode: postcode || null,
    service: service || null,
    message: message || null,
    source_path: clean(input.path, 200) || null,
  }).select("id").single<{ id: string }>();
  if (error) return { ok: false, error: "Something went wrong." };

  const c = site.content;
  const lines = [
    `New enquiry from your website, ${c.businessName}:`,
    "",
    `Name: ${name}`,
    phone && `Phone: ${phone}`,
    email && `Email: ${email}`,
    postcode && `Postcode: ${postcode}`,
    service && `Service: ${service}`,
    message && `Message: ${message}`,
    "",
    phone ? `Call them back as soon as you can: ${phone}` : `Reply to them as soon as you can: ${email}`,
    "",
    "Sent by ASC Development",
  ].filter((l): l is string => typeof l === "string");

  try {
    const { data: client } = await db().from("clients").select("*").eq("id", site.client_id).maybeSingle<Client>();
    const to = c.email || client?.email;
    if (to) {
      await sendEmail({
        to,
        subject: `New enquiry: ${name}${service ? ` (${service})` : ""}`,
        text: lines.join("\n"),
        replyTo: email || env.adminEmail,
      });
    }
  } catch (err) {
    console.error("Enquiry email failed", err);
  }
  // Ayush's copy goes out even if the client's email fails.
  try {
    await notifyAdmin(`Lead for ${c.businessName}: ${name}`, lines);
  } catch (err) {
    console.error("Admin lead email failed", err);
  }
  // Lead flow (brochure, info check, chase) when it's switched on for this client. Runs after the response.
  if (saved) {
    after(async () => {
      const { data: owner } = await db().from("clients").select("*").eq("id", site.client_id).maybeSingle<Client>();
      if (owner) await intakeLead({ client: owner, channel: "website", sourceRef: `enquiry:${saved.id}`, enquiryId: saved.id, name, phone, email, postcode, message: [service && `Service: ${service}`, message].filter(Boolean).join("\n") });
    });
  }
  await notifyClient(site.client_id, { title: `New quote request: ${name}`, body: leadSummary({ phone, service, postcode, message }), url: phone ? `tel:${phone.replace(/[^+\d]/g, "")}` : "/" });
  return { ok: true };
}


const leadSummary = (l: { phone?: string; service?: string; postcode?: string; message?: string }) =>
  [l.service, l.postcode, l.phone && `Call ${l.phone}`, l.message && `"${l.message.slice(0, 140)}"`].filter(Boolean).join(" · ") || "Tap to see the details.";

export type LeadInput = Omit<EnquiryInput, "siteId"> & { t?: string; photos?: unknown; meta?: MetaClick };

/**
 * A quote form on a website we don't host. The site's tracking token says whose lead it is.
 * Saves it, adds the customer to the CRM as a new lead, emails the owner and ASC, and pings the owner's phone.
 */
export async function createExternalLead(input: LeadInput): Promise<{ ok: boolean; error?: string }> {
  if (clean(input.company, 200)) return { ok: true }; // bot
  const token = clean(input.t, 40);
  if (!/^[0-9a-f]{16}$/.test(token)) return { ok: false, error: "Something went wrong." };

  const name = clean(input.name, 120);
  const phone = clean(input.phone, 40);
  const email = clean(input.email, 160);
  const postcode = clean(input.postcode, 20);
  const service = clean(input.service, 120);
  const message = clean(input.message, 2000);
  const path = clean(input.path, 200);
  if (!name) return { ok: false, error: "Please add your name." };
  if (!phone && !email) return { ok: false, error: "Please add a phone number so we can get back to you." };

  const { data: settings } = await db().from("seo_settings").select("client_id").eq("tracking_token", token).maybeSingle<{ client_id: string }>();
  if (!settings) return { ok: false, error: "Something went wrong." };
  const { data: client } = await db().from("clients").select("*").eq("id", settings.client_id).maybeSingle<Client>();
  if (!client) return { ok: false, error: "Something went wrong." };

  // A form can't flood the owner's phone: 30 leads an hour is far beyond any real site.
  const { count } = await db().from("enquiries").select("id", { count: "exact", head: true }).eq("client_id", client.id).gte("created_at", new Date(Date.now() - 3600_000).toISOString());
  if ((count ?? 0) >= 30) return { ok: false, error: "Please call us instead." };

  const { data: enquiry, error } = await db().from("enquiries").insert({ site_id: null, client_id: client.id, name, phone: phone || null, email: email || null, postcode: postcode || null, service: service || null, message: message || null, source_path: path || null, meta: input.meta && Object.keys(input.meta).length ? input.meta : null }).select("id").single<{ id: string }>();
  if (error) return { ok: false, error: "Something went wrong." };

  // Photos of the job (roof, driveway...), up to 4. A bad photo is skipped, never the lead.
  const photoPaths: string[] = [];
  if (enquiry && Array.isArray(input.photos)) {
    for (const [i, raw] of input.photos.slice(0, 4).entries()) {
      const ph = checkPhoto(raw);
      if (!ph.ok) continue;
      const ext = ph.type === "image/png" ? "png" : ph.type === "image/webp" ? "webp" : "jpg";
      const path = `leads/${client.id}/${enquiry.id}/${i + 1}.${ext}`;
      const { error: upErr } = await db().storage.from(ASSETS_BUCKET).upload(path, ph.bytes, { contentType: ph.type, upsert: true });
      if (upErr) console.error("Lead photo upload failed", client.id, upErr.message);
      else photoPaths.push(path);
    }
    if (photoPaths.length) await db().from("enquiries").update({ photos: photoPaths }).eq("id", enquiry.id);
  }

  // Into the CRM as a new lead, with what they asked for as a note. A failure here never loses the lead.
  let contactId: string | null = null;
  try {
    const e164 = normalizePhone(phone, client.country);
    if (e164) {
      const { data: existing } = await db().from("contacts").select("id, name, stage, email").eq("client_id", client.id).eq("phone", e164).maybeSingle<{ id: string; name: string | null; stage: string | null; email: string | null }>();
      if (existing) {
        contactId = existing.id;
        await db().from("contacts").update({ name: existing.name || name, email: existing.email || email || null, stage: existing.stage ?? "new", stage_changed_at: existing.stage ? undefined : new Date().toISOString() }).eq("id", existing.id);
      } else {
        const { data: made } = await db().from("contacts").insert({ client_id: client.id, phone: e164, name, email: email || null, stage: "new", stage_changed_at: new Date().toISOString() }).select("id").single<{ id: string }>();
        contactId = made?.id ?? null;
      }
      if (contactId) {
        const note = ["Quote request from the website", service && `Service: ${service}`, postcode && `Postcode: ${postcode}`, email && `Email: ${email}`, message && `Message: ${message}`, photoPaths.length && `Photos: ${photoPaths.length} attached (see the thread)`].filter(Boolean).join("\n");
        await db().from("contact_notes").insert({ client_id: client.id, contact_id: contactId, body: note });
        if (enquiry) await db().from("enquiries").update({ contact_id: contactId }).eq("id", enquiry.id);
        await db().rpc("bump_conversation", { p_contact: contactId, p_preview: `Quote request${service ? `: ${service}` : ""}`, p_direction: "inbound", p_unread: true });
      }
    }
  } catch (err) {
    console.error("Lead CRM step failed", client.id, err instanceof Error ? err.message : err);
  }

  const business = clientLabel(client);
  const lines = [`New quote request from your website, ${business}:`, "", `Name: ${name}`, phone && `Phone: ${phone}`, email && `Email: ${email}`, postcode && `Postcode: ${postcode}`, service && `Service: ${service}`, message && `Message: ${message}`, photoPaths.length ? `Photos: ${photoPaths.length} (open the lead in your app to see them)` : null, "", phone ? `Call them back as soon as you can: ${phone}` : `Reply to them as soon as you can: ${email}`, "", "Sent by ASC Development"].filter((l): l is string => typeof l === "string");
  try {
    if (client.email) await sendEmail({ to: client.email, subject: `New quote request: ${name}${service ? ` (${service})` : ""}`, text: lines.join("\n"), replyTo: email || env.adminEmail });
  } catch (err) {
    console.error("Lead email failed", err);
  }
  // Ayush's copy goes out even if the client's email fails.
  try {
    await notifyAdmin(`Lead for ${business}: ${name}`, lines);
  } catch (err) {
    console.error("Admin lead email failed", err);
  }

  // Copy to the client's own CRM board if they've connected Monday.com (never blocks or breaks the lead).
  const pushed = await pushLeadToMonday(client.id, {
    name, phone: normalizePhone(phone, client.country) || phone || null, email: email || null, postcode: postcode || null, service: service || null, message: message || null,
    photos: photoPaths.length, page: path || null, crmUrl: contactId ? `${process.env.APP_URL?.replace(/\/$/, "") || "https://app.ascdev.tech"}/crm/${client.dashboard_token}/c/${contactId}` : null,
    date: new Date().toLocaleDateString("en-CA", { timeZone: client.timezone || "Europe/London" }),
  }).catch(() => null);
  const mondayItemId = pushed?.match(/^monday: item (\d+)$/)?.[1] ?? null;
  if (mondayItemId && enquiry) await db().from("enquiries").update({ monday_item_id: mondayItemId }).eq("id", enquiry.id).then(undefined, () => null);

  // Tell Meta a lead came in (same event id as the page's pixel, so it's counted once).
  const capi = await clientCapi(client.id).catch(() => null);
  if (capi && enquiry) {
    await sendCapiEvent({
      clientId: client.id, cfg: capi, eventName: "Lead", eventId: input.meta?.eventId || `lead-${enquiry.id}`, actionSource: "website", url: input.meta?.url,
      userData: userData({ email, phoneE164: normalizePhone(phone, client.country), name, postcode, country: client.country || "GB", externalId: enquiry.id, click: input.meta, withBrowser: true }),
      customData: { content_name: service || "Quote request" }, enquiryId: enquiry.id, mondayItemId,
    });
  }

  await db().rpc("track_seo_event", { p_token: token, p_kind: "form", p_path: path.startsWith("/") ? path : "/", p_source: "direct" }).then(undefined, () => null);
  const e164 = normalizePhone(phone, client.country);

  // With the lead flow on, the customer's first message comes from it (thanks, brochure, what's missing), so no separate thank-you.
  const flowOn = (await flowConfig(client.id).catch(() => null))?.enabled === true;
  if (flowOn && enquiry) {
    after(() => intakeLead({ client, channel: "website", sourceRef: `enquiry:${enquiry.id}`, enquiryId: enquiry.id, contactId, name, phone, email, postcode, message: [service && `Service: ${service}`, message].filter(Boolean).join("\n"), photos: photoPaths, photoCount: photoPaths.length }));
  }

  // Instant thank-you text from the business number, so the customer knows it landed. Their reply joins the same thread.
  if (!flowOn && contactId && e164 && isTextable(e164, client.country === "US" ? "US" : "GB") && client.twilio_number) {
    try {
      const { data: ct } = await db().from("contacts").select("opted_out_at").eq("id", contactId).maybeSingle<{ opted_out_at: string | null }>();
      const { data: cfg } = await db().from("seo_settings").select("config").eq("client_id", client.id).maybeSingle<{ config: { leadTextBack?: boolean } | null }>();
      const { count: recent } = await db().from("sms_log").select("id", { count: "exact", head: true }).eq("contact_id", contactId).eq("kind", "lead_thanks").gte("created_at", new Date(Date.now() - 12 * 3600_000).toISOString());
      const wa = leadWhatsAppConfig(cfg?.config);
      const sentOnWhatsApp = !ct?.opted_out_at && !recent && wa ? await sendLeadWhatsApp({ client, cfg: wa, to: e164, customerName: name, business, contactId }) : false;
      if (!sentOnWhatsApp && !ct?.opted_out_at && cfg?.config?.leadTextBack !== false && !recent) {
        await sendSms({ client, to: e164, body: leadThanksText({ customerName: name, service, ownerFirstName: client.first_name, business }), kind: "lead_thanks", contactId });
      }
    } catch (err) {
      console.error("Lead thank-you text failed", client.id, err instanceof Error ? err.message : err);
    }
  }

  await notifyClient(client.id, {
    title: `New quote request: ${name}`,
    body: leadSummary({ phone: e164 ? displayPhone(e164) : phone, service, postcode, message }),
    url: contactId ? `/m/${client.dashboard_token}/c/${contactId}` : `/m/${client.dashboard_token}`,
    tag: contactId ?? undefined,
  });
  return { ok: true };
}
