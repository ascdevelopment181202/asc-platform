// Pure checks of a client's website against its Google Business Profile. No server imports, so it is unit tested.
import type { ProfileData } from "./health";

const digits = (s: string) => s.replace(/\D/g, "");

/** Every way a phone number might be written on a page, as bare digits: +447775900145 → 447775900145 and 07775900145. */
export function phoneForms(phone: string, country: "GB" | "US" = "GB"): string[] {
  const d = digits(phone);
  if (!d) return [];
  const out = new Set([d]);
  if (country === "GB" && d.startsWith("44")) out.add(`0${d.slice(2)}`);
  if (country === "GB" && d.startsWith("0")) out.add(`44${d.slice(1)}`);
  if (country === "US" && d.length === 11 && d.startsWith("1")) out.add(d.slice(1));
  if (country === "US" && d.length === 10) out.add(`1${d}`);
  return [...out];
}

/** The UK postcode or US ZIP in an address, uppercased without spaces. */
export function postcodeOf(address: string, country: "GB" | "US" = "GB"): string | null {
  if (country === "US") return address.match(/\b\d{5}(?:-\d{4})?\b/)?.[0]?.slice(0, 5) ?? null;
  return address.toUpperCase().match(/\b[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}\b/)?.[0]?.replace(/\s+/g, "") ?? null;
}

const norm = (s: string) => s.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "");

export type NapGap = { label: string; profile: string };

/** What the profile shows that the home page doesn't: name, phone, postcode. Empty when they match. */
export function napGaps(profile: ProfileData, html: string, country: "GB" | "US" = "GB"): NapGap[] {
  const text = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ");
  const flat = norm(text.replace(/<[^>]+>/g, " "));
  const allDigits = digits(text);
  const gaps: NapGap[] = [];
  if (profile.name && norm(profile.name).length >= 4 && !flat.includes(norm(profile.name))) gaps.push({ label: "Business name", profile: profile.name });
  if (profile.phone) {
    const forms = phoneForms(profile.phone, country);
    if (forms.length && !forms.some((f) => allDigits.includes(f))) gaps.push({ label: "Phone", profile: profile.phone });
  }
  const pc = profile.address ? postcodeOf(profile.address, country) : null;
  if (pc && !text.toUpperCase().replace(/\s+/g, "").includes(pc)) gaps.push({ label: "Address", profile: profile.address ?? pc });
  return gaps;
}

const GENERIC = new Set(["contractor", "contractors", "service", "services", "company", "specialist", "specialists", "shop", "store", "supplier", "business", "general", "agency", "consultant"]);

/** "Pressure washing service" → "Pressure washing". Null when nothing specific is left ("General Contractor"). */
export function serviceFromCategory(category: string): string | null {
  const words = category.trim().split(/\s+/).filter((w) => !GENERIC.has(w.toLowerCase()));
  if (!words.length) return null;
  const s = words.join(" ").toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

const stem = (w: string) => w.toLowerCase().replace(/(ing|es|s)$/, "");

/** Does any of these site paths, or any listed service, already cover this service? */
export function covered(service: string, paths: string[], services: string[]): boolean {
  const key = service.split(/\s+/).map(stem).filter((w) => w.length >= 3);
  if (!key.length) return true;
  const hit = (s: string) => key.every((w) => s.toLowerCase().includes(w));
  return paths.some(hit) || services.some(hit);
}

/** Services the profile's own categories name that have no page on the site and aren't in the SEO service list. */
export function categoryPageGaps(profile: ProfileData, paths: string[], services: string[]): string[] {
  const cats = [profile.category, ...(profile.additionalCategories ?? [])].filter((c): c is string => !!c);
  const out: string[] = [];
  for (const c of cats) {
    const s = serviceFromCategory(c);
    if (s && !covered(s, paths, services) && !out.some((o) => o.toLowerCase() === s.toLowerCase())) out.push(s);
  }
  return out;
}
