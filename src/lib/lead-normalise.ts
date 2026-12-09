import type { LeadInput } from "./enquiries";

const str = (v: unknown) => (typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "");

/** Extra answers a landing-page quiz may send, in the order they read best in a note. */
const EXTRAS: [string, string][] = [
  ["owner", "Owns the property"],
  ["house_type", "Property"],
  ["timing", "When"],
  ["street", "Street"],
  ["in_area", "In our area"],
  ["area_note", "Area note"],
  ["page_url", "Page"],
];

/**
 * Accepts our own quote form and the quiz-style payloads other builders send
 * ({ source, postcode, owner, house_type, timing, name, phone, email, street, page_url, gclid... }).
 * Anything we don't have a field for is kept in the message so nothing is lost.
 */
export function normaliseLead(raw: Record<string, unknown>): LeadInput {
  const name = str(raw.name) || [str(raw.first_name), str(raw.last_name)].filter(Boolean).join(" ") || str(raw.full_name);
  const extras = EXTRAS.map(([k, label]) => (str(raw[k]) ? `${label}: ${str(raw[k])}` : "")).filter(Boolean);
  const ads = ["gclid", "gbraid", "wbraid", "fbclid"].filter((k) => str(raw[k])).map((k) => k);
  const message = [str(raw.message), ...extras, ads.length ? `Came from an ad (${ads.join(", ")})` : ""].filter(Boolean).join("\n");
  const source = str(raw.source);
  let path = str(raw.path);
  if (!path && str(raw.page_url)) {
    try {
      path = new URL(str(raw.page_url)).pathname;
    } catch {
      path = "";
    }
  }
  return {
    t: str(raw.t) || undefined,
    name,
    phone: str(raw.phone) || str(raw.phone_number),
    email: str(raw.email),
    postcode: str(raw.postcode) || str(raw.post_code),
    service: str(raw.service) || (source ? source.replace(/\s*\(website\)\s*$/i, "") : ""),
    message,
    company: str(raw.company),
    path,
    photos: raw.photos,
  };
}
