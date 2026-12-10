import { createHash } from "node:crypto";

/**
 * Meta Conversions API, pure parts. A client's setting lives in seo_settings.config.metaCapi:
 * { datasetId, tokenEnv, testCode? }. The access token sits in the Vercel env var named by tokenEnv,
 * never in the database.
 */
export type MetaCapiConfig = { datasetId: string; tokenEnv: string; testCode: string | null };

export const metaCapiConfig = (config: unknown): MetaCapiConfig | null => {
  const c = (config as { metaCapi?: Record<string, unknown> } | null)?.metaCapi;
  if (!c) return null;
  const datasetId = typeof c.datasetId === "string" ? c.datasetId : "";
  const tokenEnv = typeof c.tokenEnv === "string" ? c.tokenEnv : "";
  const testCode = typeof c.testCode === "string" && /^TEST\w{1,40}$/.test(c.testCode) ? c.testCode : null;
  return /^\d{6,20}$/.test(datasetId) && /^[A-Z][A-Z0-9_]{2,60}$/.test(tokenEnv) ? { datasetId, tokenEnv, testCode } : null;
};

/** What the browser and request tell us about the click, kept with the lead so later CRM events still match. */
export type MetaClick = { fbc?: string; fbp?: string; ip?: string; ua?: string; eventId?: string; url?: string };

const FBC = /^fb\.\d\.\d{10,13}\.[\w-]{10,500}$/;
const FBP = /^fb\.\d\.\d{10,13}\.\d{5,25}$/;

/** fbc from the _fbc cookie, or built from the ?fbclid= of the ad click when the pixel hasn't set one. */
export function metaClick(raw: { fbc?: unknown; fbp?: unknown; fbclid?: unknown; event_id?: unknown; page_url?: unknown }, ip: string | null, ua: string | null, now = Date.now()): MetaClick {
  const s = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  let fbc = s(raw.fbc);
  const fbclid = s(raw.fbclid);
  if (!FBC.test(fbc)) fbc = /^[\w-]{10,500}$/.test(fbclid) ? `fb.1.${now}.${fbclid}` : "";
  const fbp = FBP.test(s(raw.fbp)) ? s(raw.fbp) : "";
  const eventId = /^[\w-]{8,64}$/.test(s(raw.event_id)) ? s(raw.event_id) : "";
  const url = /^https:\/\/[^\s]{4,500}$/.test(s(raw.page_url)) ? s(raw.page_url) : "";
  const out: MetaClick = {};
  if (fbc) out.fbc = fbc;
  if (fbp) out.fbp = fbp;
  if (ip && ip.length <= 64) out.ip = ip;
  if (ua) out.ua = ua.slice(0, 400);
  if (eventId) out.eventId = eventId;
  if (url) out.url = url;
  return out;
}

const sha = (v: string) => createHash("sha256").update(v).digest("hex");

/** Meta's normalisation before hashing: lower case, trimmed; phone as digits with country code; postcode without spaces. */
export function userData(p: { email?: string | null; phoneE164?: string | null; name?: string | null; postcode?: string | null; country?: string | null; externalId?: string | null; leadId?: string | null; click?: MetaClick | null; withBrowser?: boolean }) {
  const u: Record<string, unknown> = {};
  const email = p.email?.trim().toLowerCase();
  if (email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) u.em = [sha(email)];
  const phone = p.phoneE164?.replace(/\D/g, "");
  if (phone && phone.length >= 8) u.ph = [sha(phone)];
  const parts = (p.name ?? "").trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (parts.length) u.fn = [sha(parts[0])];
  if (parts.length > 1) u.ln = [sha(parts[parts.length - 1])];
  const zp = p.postcode?.toLowerCase().replace(/\s+/g, "");
  if (zp) u.zp = [sha(zp)];
  if (p.country) u.country = [sha(p.country.toLowerCase())];
  if (p.externalId) u.external_id = [sha(p.externalId)];
  if (p.leadId && /^\d{6,25}$/.test(p.leadId)) u.lead_id = Number(p.leadId) <= Number.MAX_SAFE_INTEGER ? Number(p.leadId) : p.leadId;
  if (p.click?.fbc) u.fbc = p.click.fbc;
  if (p.click?.fbp) u.fbp = p.click.fbp;
  if (p.withBrowser && p.click?.ip) u.client_ip_address = p.click.ip;
  if (p.withBrowser && p.click?.ua) u.client_user_agent = p.click.ua;
  return u;
}

/**
 * The CRM stage a Monday group or status means, as the event Meta gets. Standard events where one fits
 * (Contact, Schedule, Purchase), custom ones otherwise. "New" stages send nothing: the Lead event already did.
 */
export type Stage = "Contact" | "Quoted" | "Schedule" | "Purchase" | "LeadLost";
export function stageFor(label: string): Stage | null {
  const t = label.toLowerCase();
  if (!t.trim() || /^\s*new\b/.test(t)) return null;
  if (/\blost\b|not interested|no reply|no answer|unqualified|not qualified|dead|cancel|declin|time ?waster|wasted|spam|out of area/.test(t)) return "LeadLost";
  if (/complete|completed|\bwon\b|\bpaid\b|\bdone\b|finished|invoiced/.test(t)) return "Purchase";
  if (/book|schedul|confirmed|accepted/.test(t)) return "Schedule";
  if (/quot/.test(t)) return "Quoted";
  if (/active|contacted|spoke|called|in progress|follow/.test(t)) return "Contact";
  return null;
}

/** A money figure from a Monday column ("£595", "1,250.00"), or null. */
export function moneyValue(text: string | null | undefined): number | null {
  const m = (text ?? "").replace(/,/g, "").match(/\d+(\.\d{1,2})?/);
  const n = m ? Number(m[0]) : NaN;
  return Number.isFinite(n) && n > 0 && n < 1_000_000 ? n : null;
}
