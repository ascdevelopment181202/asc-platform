// Lead flow (week 1 of the Surface Magic job flow). Pure helpers: no I/O, safe to test.
//
// A lead moves New -> Needs info -> Ready to quote. On arrival the customer gets the brochure for their
// industry and, in the same message, a request for exactly what's missing. The morning sweep chases on
// the configured days, then gives the office a call task.

export type LeadChannel = "website" | "whatsapp" | "email" | "text" | "messenger" | "instagram" | "phone";
export type LeadStage = "new" | "needs_info" | "ready_to_quote" | "quoted" | "won" | "booked" | "done" | "lost";
export type Detail = "address" | "photos" | "sizes" | "surface";

export const DETAILS: Detail[] = ["address", "photos", "sizes", "surface"];
export const OPEN_STAGES: LeadStage[] = ["new", "needs_info", "ready_to_quote"];

export const STAGE_LABEL: Record<LeadStage, string> = {
  new: "New",
  needs_info: "Needs info",
  ready_to_quote: "Ready to quote",
  quoted: "Quoted",
  won: "Won, to book",
  booked: "Booked",
  done: "Done",
  lost: "Lost",
};

export const CHANNEL_LABEL: Record<LeadChannel, string> = {
  website: "Website form",
  whatsapp: "WhatsApp",
  email: "Email",
  text: "Text",
  messenger: "Facebook",
  instagram: "Instagram",
  phone: "Phone",
};

/** How each missing detail is asked for, in plain words a customer understands. */
export const ASK_FOR: Record<Detail, string> = {
  address: "the address of the job (or at least the postcode)",
  photos: "a couple of photos of the damage or the area, one close up and one from further back",
  sizes: "rough sizes, or how many items (for example 2 shower trays, or about 20 square metres of floor)",
  surface: "what the surface is (for example bath, shower tray, tiles, worktop, uPVC door or wooden floor)",
};

export const DETAIL_LABEL: Record<Detail, string> = { address: "Address", photos: "Photos", sizes: "Sizes", surface: "Surface" };

export type Brochure = { key: string; label: string; url: string; keywords: string[] };

export type LeadFlowConfig = {
  enabled: boolean;
  brochures: Brochure[];
  defaultBrochure: string | null; // key used when no industry is recognised
  required: Detail[];
  chaseDays: number[]; // days after the first ask, e.g. [2, 5]
  sweepHour: number; // local hour the morning sweep runs, 0 to 23
  officeName: string; // who gets the call task after the last chase, e.g. "Jade"
  signOff: string; // how messages are signed, e.g. "Paul, Surface Magic"
  replyTo: string | null; // where customer email replies go
  businessContext: string; // a line telling Claude what the business does
  inbox: string | null; // the address enquiry emails are forwarded to, e.g. surfacemagic@in.ascdev.tech
  technicians: { name: string; mobile: string }[]; // who gets job links
  vatPercent: number; // added to quotes, 20 for a VAT-registered UK business
};

const DEFAULTS: LeadFlowConfig = {
  enabled: false,
  brochures: [],
  defaultBrochure: null,
  required: ["address", "photos", "sizes", "surface"],
  chaseDays: [2, 5],
  sweepHour: 7,
  officeName: "the office",
  signOff: "",
  replyTo: null,
  businessContext: "",
  inbox: null,
  technicians: [],
  vatPercent: 20,
};

const str = (v: unknown, max = 300) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** Reads seo_settings.config.leadFlow, dropping anything malformed. Never throws. */
export function leadFlowConfig(config: unknown): LeadFlowConfig {
  const c = (config as { leadFlow?: Record<string, unknown> } | null)?.leadFlow;
  if (!c || typeof c !== "object") return { ...DEFAULTS };
  const brochures: Brochure[] = Array.isArray(c.brochures)
    ? (c.brochures as Record<string, unknown>[])
        .map((b) => ({
          key: str(b?.key, 40).toLowerCase().replace(/[^a-z0-9_]/g, "_"),
          label: str(b?.label, 80),
          url: str(b?.url, 500),
          keywords: Array.isArray(b?.keywords) ? (b.keywords as unknown[]).map((k) => str(k, 40).toLowerCase()).filter(Boolean).slice(0, 30) : [],
        }))
        .filter((b) => b.key && b.label && /^https:\/\//.test(b.url))
        .slice(0, 12)
    : [];
  const required = Array.isArray(c.required) ? DETAILS.filter((d) => (c.required as unknown[]).includes(d)) : DEFAULTS.required;
  const chaseDays = Array.isArray(c.chaseDays)
    ? [...new Set((c.chaseDays as unknown[]).map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= 30))].sort((a, b) => a - b).slice(0, 4)
    : DEFAULTS.chaseDays;
  const hour = Number(c.sweepHour);
  const def = str(c.defaultBrochure, 40);
  return {
    enabled: c.enabled === true,
    brochures,
    defaultBrochure: def && brochures.some((b) => b.key === def) ? def : null,
    required,
    chaseDays,
    sweepHour: Number.isInteger(hour) && hour >= 0 && hour <= 23 ? hour : DEFAULTS.sweepHour,
    officeName: str(c.officeName, 40) || DEFAULTS.officeName,
    signOff: str(c.signOff, 80),
    replyTo: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(str(c.replyTo, 160)) ? str(c.replyTo, 160) : null,
    businessContext: str(c.businessContext, 600),
    inbox: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(str(c.inbox, 160)) ? str(c.inbox, 160).toLowerCase() : null,
    technicians: Array.isArray(c.technicians)
      ? (c.technicians as Record<string, unknown>[]).map((t) => ({ name: str(t?.name, 40), mobile: str(t?.mobile, 20) })).filter((t) => t.name).slice(0, 20)
      : [],
    vatPercent: [0, 5, 20].includes(Number(c.vatPercent)) ? Number(c.vatPercent) : DEFAULTS.vatPercent,
  };
}

/** The brochure whose keywords appear most in what the customer wrote, else the default. */
export function pickBrochure(text: string, brochures: Brochure[], fallback: string | null = null): Brochure | null {
  const t = ` ${text.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ")} `;
  let best: Brochure | null = null;
  let score = 0;
  for (const b of brochures) {
    const s = b.keywords.reduce((n, k) => n + (t.includes(` ${k} `) || (k.length > 4 && t.includes(k)) ? 1 : 0), 0);
    if (s > score) {
      best = b;
      score = s;
    }
  }
  return best ?? brochures.find((b) => b.key === fallback) ?? null;
}

export type LeadFacts = {
  message: string;
  postcode?: string | null;
  address?: string | null;
  photoCount: number;
  surface?: string | null;
  sizes?: string | null;
};

const UK_POSTCODE = /\b([A-Z]{1,2}\d[A-Z\d]?)\s*(\d[A-Z]{2})\b/i;
const US_ZIP = /\b\d{5}(?:-\d{4})?\b/;
const STREET = /\b\d{1,4}[a-z]?\s+[a-z][a-z' ]{2,40}\b(street|st|road|rd|avenue|ave|lane|ln|close|drive|dr|way|court|ct|crescent|place|grove|terrace|gardens|park|hill|view|walk|mews|square)\b/i;
const SIZE = /(\b\d+(\.\d+)?\s*(m2|m²|sq\s*m|sqm|square\s*(metres|meters|feet|foot|ft)|sq\s*ft|metres|meters|mm|cm|ft|feet)\b)|(\b\d+\s*(x|by)\s*\d+\b)|(\b(one|two|three|four|five|six|seven|eight|nine|ten|\d+)\s+(baths?|bathtubs?|shower\s*trays?|trays?|rooms?|bathrooms?|doors?|windows?|worktops?|tiles?|sinks?|floors?|steps?|plots?|units?|frames?|panels?)\b)|(\b(a|an|the|my|our)\s+(bath|bathtub|shower\s*tray|door|worktop|sink|window|front door|back door|floor)\b)/i;
const SURFACES = ["bath", "bathtub", "shower", "tray", "tile", "tiles", "worktop", "counter", "sink", "basin", "enamel", "acrylic", "upvc", "pvc", "door", "window", "frame", "laminate", "wood", "wooden", "floor", "flooring", "stone", "granite", "marble", "quartz", "porcelain", "ceramic", "kitchen", "cupboard", "unit", "step", "stairs", "decking", "glass", "composite", "resin", "vinyl", "lvt", "toilet"];

/** Which details are plainly there, without AI. Claude's read is merged on top of this. */
export function ruleCheck(f: LeadFacts, required: Detail[]): { found: Record<Detail, boolean>; missing: Detail[] } {
  const m = ` ${f.message.toLowerCase()} `;
  const found: Record<Detail, boolean> = {
    address: !!(f.address?.trim() || (f.postcode && (UK_POSTCODE.test(f.postcode) || US_ZIP.test(f.postcode))) || UK_POSTCODE.test(f.message) || STREET.test(f.message)),
    photos: f.photoCount > 0,
    sizes: !!(f.sizes?.trim() || SIZE.test(f.message)),
    surface: !!(f.surface?.trim() || SURFACES.some((s) => m.includes(` ${s} `) || m.includes(` ${s}s `) || m.includes(` ${s},`) || m.includes(` ${s}.`))),
  };
  return { found, missing: required.filter((d) => !found[d]) };
}

export type AiRead = {
  industry?: string | null;
  surface?: string | null;
  sizes?: string | null;
  address?: string | null;
  postcode?: string | null;
  summary?: string | null;
  missing?: string[] | null;
  ask?: string | null;
};

/** Cleans Claude's JSON: only known details, an industry from the brochure list, short strings. */
export function cleanAiRead(raw: unknown, brochureKeys: string[]): AiRead | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const s = (k: string, max: number) => {
    const v = str(r[k], max);
    return v && !/^(none|null|n\/a|unknown|not (given|provided|stated))$/i.test(v) ? v.replace(/\s*—\s*/g, ", ") : null;
  };
  const industry = s("industry", 40)?.toLowerCase().replace(/[^a-z0-9_]/g, "_") ?? null;
  return {
    industry: industry && brochureKeys.includes(industry) ? industry : null,
    surface: s("surface", 120),
    sizes: s("sizes", 160),
    address: s("address", 200),
    postcode: s("postcode", 12)?.toUpperCase() ?? null,
    summary: s("summary", 160),
    missing: Array.isArray(r.missing) ? DETAILS.filter((d) => (r.missing as unknown[]).includes(d)) : null,
    ask: s("ask", 700),
  };
}

/**
 * What's still missing once both reads are in. Photos are a fact (we counted them), so Claude can't
 * overrule that. For words, a detail counts as found if either read found it.
 */
export function mergeMissing(rule: { found: Record<Detail, boolean> }, ai: AiRead | null, required: Detail[]): Detail[] {
  const aiFound: Partial<Record<Detail, boolean>> = ai
    ? { address: !!(ai.address || ai.postcode), sizes: !!ai.sizes, surface: !!ai.surface }
    : {};
  return required.filter((d) => {
    if (d === "photos") return !rule.found.photos;
    return !(rule.found[d] || aiFound[d]);
  });
}

export const stageFor = (missing: Detail[]): LeadStage => (missing.length ? "needs_info" : "ready_to_quote");

const firstName = (name: string | null | undefined) => {
  const f = (name ?? "").trim().split(/\s+/)[0]?.replace(/[^A-Za-z'-]/g, "") ?? "";
  return f ? `${f[0].toUpperCase()}${f.slice(1).toLowerCase()}` : "";
};

const listOf = (items: string[]) => (items.length <= 1 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`);

/**
 * The one message a new lead gets: thanks, the brochure link, and exactly what's missing.
 * Plain characters only so it's one cheap text where possible; no em dashes.
 */
export function firstMessage(p: { name: string | null; business: string; signOff: string; brochure: Brochure | null; missing: Detail[]; channel: "email" | "text"; ask?: string | null }): string {
  const hi = firstName(p.name) ? `Hi ${firstName(p.name)}` : "Hi";
  const brochure = p.brochure ? (p.channel === "email" ? `Here's our ${p.brochure.label.toLowerCase()} brochure so you can see what we do and the results: ${p.brochure.url}` : `Our ${p.brochure.label.toLowerCase()} brochure: ${p.brochure.url}`) : "";
  const sign = p.signOff || p.business;
  let body: string;
  if (!p.missing.length) {
    body = `${hi}, thanks for getting in touch with ${p.business}. We've got everything we need and will send your quote shortly.`;
  } else if (p.ask && p.ask.length > 20 && !/[—–]/.test(p.ask)) {
    body = `${hi}, thanks for getting in touch with ${p.business}. ${p.ask}`;
  } else {
    const wants = p.missing.map((d) => ASK_FOR[d]);
    body = p.channel === "email"
      ? `${hi}, thanks for getting in touch with ${p.business}. So we can price it properly, could you reply with:\n\n${wants.map((w) => `- ${w}`).join("\n")}\n\nAs soon as we have that we'll send your quote.`
      : `${hi}, thanks for your enquiry to ${p.business}. To price it, could you reply with ${listOf(wants)}?`;
  }
  return [body, brochure, p.channel === "email" ? `Thanks,\n${sign}` : `Thanks, ${sign}`].filter(Boolean).join(p.channel === "email" ? "\n\n" : " ");
}

/** The morning chase, shorter each time. */
export function chaseMessage(p: { name: string | null; business: string; signOff: string; missing: Detail[]; n: number; channel: "email" | "text" }): string {
  const hi = firstName(p.name) ? `Hi ${firstName(p.name)}` : "Hi";
  const what = listOf(p.missing.map((d) => (d === "photos" ? "a couple of photos" : d === "address" ? "the address or postcode" : d === "sizes" ? "rough sizes" : "what the surface is")));
  const sign = p.signOff || p.business;
  const line = p.n <= 1
    ? `${hi}, just following up on your enquiry to ${p.business}. If you can send ${what}, we'll get your quote over straight away.`
    : `${hi}, one last nudge from ${p.business}: we still need ${what} to price your job. Just reply here whenever suits.`;
  return p.channel === "email" ? `${line}\n\nThanks,\n${sign}` : `${line} Thanks, ${sign}`;
}

const DAY = 86400_000;

/**
 * What the morning sweep should do with a lead waiting on info: chase number n, hand it to the office, or nothing.
 * Day counts run from the first ask. Hand-off comes one day after the last chase so the customer has time to reply.
 */
export function sweepAction(l: { stage: LeadStage; info_requested_at: string | null; chase_count: number; handed_off_at: string | null }, chaseDays: number[], now = new Date()): { kind: "chase"; n: number } | { kind: "handoff" } | null {
  if (l.stage !== "needs_info" || !l.info_requested_at || l.handed_off_at) return null;
  const days = Math.floor((now.getTime() - new Date(l.info_requested_at).getTime()) / DAY);
  const next = chaseDays[l.chase_count];
  if (next !== undefined) return days >= next ? { kind: "chase", n: l.chase_count + 1 } : null;
  const last = chaseDays[chaseDays.length - 1] ?? 0;
  return days >= last + 1 ? { kind: "handoff" } : null;
}

/** The local hour in a time zone, 0 to 23. */
export function localHour(tz: string, now = new Date()): number {
  const h = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: tz }).format(now));
  return Number.isFinite(h) ? h % 24 : now.getUTCHours();
}

/** The WhatsApp/text alert to the owner when a lead lands or is re-checked. */
export function ownerAlert(p: { name: string | null; channel: LeadChannel; brochureLabel: string | null; missing: Detail[]; summary: string | null }): { title: string; body: string } {
  const who = p.name?.trim() || "Someone";
  const title = `New lead: ${who}${p.brochureLabel ? ` (${p.brochureLabel})` : ""}`;
  const state = p.missing.length ? `Needs ${listOf(p.missing.map((d) => DETAIL_LABEL[d].toLowerCase()))}, we've asked them.` : "Ready to quote.";
  const body = [CHANNEL_LABEL[p.channel], p.summary, state].filter(Boolean).join(" · ");
  return { title, body };
}

/** Appends a new message to what the customer has said so far, with a short heading, capped in length. */
export function appendMessage(prev: string | null, add: string, label: string): string {
  const next = [prev?.trim(), add.trim() ? `[${label}] ${add.trim()}` : ""].filter(Boolean).join("\n\n");
  return next.length > 6000 ? next.slice(next.length - 6000) : next;
}

/** "Name <a@b.com>" -> { name, email }. */
export function parseFrom(from: string): { name: string | null; email: string | null } {
  const m = /^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/.exec(from);
  const email = (m ? m[2] : from).trim().toLowerCase();
  return { name: m?.[1]?.trim() || null, email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null };
}

/** Strips the quoted history and signature off an email reply, so only what they just wrote is read. */
export function freshReply(text: string): string {
  const lines = text.replace(/\r/g, "").split("\n");
  const out: string[] = [];
  for (const line of lines) {
    if (/^\s*>/.test(line)) break;
    if (/^On .{4,120} wrote:\s*$/.test(line.trim())) break;
    if (/^-{2,}\s*Original Message/i.test(line.trim()) || /^From:\s/.test(line.trim())) break;
    if (/^(--|__)\s*$/.test(line) || /^Sent from my /i.test(line.trim())) break;
    out.push(line);
  }
  return out.join("\n").trim().slice(0, 4000);
}


// ---------- Week 2: quotes and follow-ups ----------

export const FOLLOW_UP_DAYS = [1, 3, 7, 21, 30];
export const LOST_REASONS = ["No reply after 30 days", "Price", "Went with someone else", "Timing", "Not something we do", "Other"];

/** What the morning sweep should do with a quote that's out: follow-up number n (by its day), mark lost, or nothing. */
export function followUpAction(l: { stage: LeadStage; quoted_at: string | null; followup_count: number }, now = new Date()): { kind: "followup"; n: number; day: number } | { kind: "lost" } | null {
  if (l.stage !== "quoted" || !l.quoted_at) return null;
  const days = Math.floor((now.getTime() - new Date(l.quoted_at).getTime()) / DAY);
  const next = FOLLOW_UP_DAYS[l.followup_count];
  if (next === undefined) return null;
  if (days < next) return null;
  return next === FOLLOW_UP_DAYS[FOLLOW_UP_DAYS.length - 1] ? { kind: "lost" } : { kind: "followup", n: l.followup_count + 1, day: next };
}

/** The follow-up for each day after the quote went out. */
export function followUpMessage(p: { name: string | null; business: string; signOff: string; day: number; link: string; channel: "email" | "text" }): string {
  const hi = firstName(p.name) ? `Hi ${firstName(p.name)}` : "Hi";
  const line: Record<number, string> = {
    1: `${hi}, just checking your quote from ${p.business} came through OK. What do you think?`,
    3: `${hi}, any thoughts on the quote? We have dates free soon if you'd like to get it booked.`,
    7: `${hi}, following up on your quote from ${p.business}. If anything needs changing, just reply and we'll sort it.`,
    21: `${hi}, your quote from ${p.business} is still valid. Accept it online and we'll find you a date.`,
  };
  const body = line[p.day] ?? line[7];
  const sign = p.signOff || p.business;
  return p.channel === "email" ? `${body}\n\nYour quote: ${p.link}\n\nThanks,\n${sign}` : `${body} ${p.link} ${sign}`;
}

export function lostWhyMessage(p: { name: string | null; business: string; signOff: string; channel: "email" | "text" }): string {
  const hi = firstName(p.name) ? `Hi ${firstName(p.name)}` : "Hi";
  const body = `${hi}, we haven't heard back so we'll close your quote for now. If you have a second, what stopped it going ahead? Just reply with a word: price, timing, went elsewhere. Either way, thanks for considering ${p.business}.`;
  return p.channel === "email" ? `${body}\n\nThanks,\n${p.signOff || p.business}` : body;
}

/** A reply to the "why" message, read as one of the lost reasons, or null. */
export function reasonFromReply(text: string): string | null {
  const t = text.toLowerCase();
  if (/price|expensive|cost|cheaper|budget/.test(t)) return "Price";
  if (/elsewhere|someone else|another (company|firm)|other company|went with/.test(t)) return "Went with someone else";
  if (/timing|time|later|next year|not now|busy|postpone/.test(t)) return "Timing";
  return null;
}

export type PriceItem = { id: string; label: string; unit: string; price_pence: number; keywords: string[]; always: boolean };
export type QuoteLine = { description: string; quantity: number; unitPence: number };

const NUM: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, twenty: 20 };

/** A rule-based draft when Claude isn't available: keyword hits, with a quantity read from "6 shower trays" or "40m2". */
export function ruleQuote(text: string, items: PriceItem[]): QuoteLine[] {
  const t = ` ${text.toLowerCase().replace(/\s+/g, " ")} `;
  const out: QuoteLine[] = [];
  for (const it of items) {
    if (it.always) continue;
    const kw = it.keywords.find((k) => k && t.includes(k.toLowerCase()));
    if (!kw) continue;
    let qty = 1;
    if (/m²|m2|sqm/.test(it.unit)) {
      const m = /(\d+(?:\.\d+)?)\s*(m2|m²|sqm|square metres|square meters)/.exec(t);
      if (m) qty = Number(m[1]);
    } else {
      const m = new RegExp(`(\\d+|${Object.keys(NUM).join("|")})\\s+(?:\\w+\\s+)?${kw.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`).exec(t);
      if (m) qty = NUM[m[1]] ?? Number(m[1]) ?? 1;
    }
    out.push({ description: it.label, quantity: Math.max(1, Math.min(qty, 999)), unitPence: it.price_pence });
  }
  for (const it of items) if (it.always) out.push({ description: it.label, quantity: 1, unitPence: it.price_pence });
  return out;
}

/** Claude's pick, checked against the real price list: only known items, prices from the list (never from Claude), sane quantities. */
export function cleanQuotePick(raw: unknown, items: PriceItem[]): QuoteLine[] | null {
  const lines = (raw as { lines?: { id?: unknown; quantity?: unknown }[] } | null)?.lines;
  if (!Array.isArray(lines)) return null;
  const out: QuoteLine[] = [];
  const seen = new Set<string>();
  for (const l of lines) {
    const it = items.find((x) => x.id === l?.id);
    const q = Number(l?.quantity);
    if (!it || seen.has(it.id) || !Number.isFinite(q) || q <= 0) continue;
    seen.add(it.id);
    out.push({ description: it.label, quantity: Math.min(Math.round(q * 100) / 100, 999), unitPence: it.price_pence });
  }
  for (const it of items) if (it.always && !seen.has(it.id)) out.push({ description: it.label, quantity: 1, unitPence: it.price_pence });
  return out.length ? out : null;
}

export function quoteTotals(lines: QuoteLine[], vatPercent: number): { subtotal: number; total: number } {
  const subtotal = Math.round(lines.reduce((s, l) => s + l.quantity * l.unitPence, 0));
  return { subtotal, total: Math.round(subtotal * (1 + vatPercent / 100)) };
}
