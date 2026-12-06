/** What a website quote request says, as label and value pairs, in the order a tradesperson reads them. */
export type EnquiryFields = {
  name: string | null;
  phone: string | null;
  email: string | null;
  postcode: string | null;
  service: string | null;
  source_path: string | null;
};

/** "/roof-cleaning-bolton" → "Roof cleaning bolton page", "/" → "Home page". */
export function pageLabel(path: string | null | undefined): string | null {
  if (!path) return null;
  const clean = path.split(/[?#]/)[0].replace(/\.html?$/, "").replace(/\/+$/, "");
  if (!clean || clean === "/index") return "Home page";
  const last = clean.split("/").filter(Boolean).pop() ?? "";
  const words = decodeURIComponent(last).replace(/[-_]+/g, " ").trim();
  if (!words) return "Home page";
  return `${words.charAt(0).toUpperCase()}${words.slice(1)} page`;
}

export function enquiryFacts(e: EnquiryFields): [string, string][] {
  const rows: [string, string | null][] = [
    ["Service", e.service],
    ["Postcode", e.postcode],
    ["Name", e.name],
    ["Phone", e.phone],
    ["Email", e.email],
    ["Sent from", pageLabel(e.source_path)],
  ];
  return rows.filter((r): r is [string, string] => !!r[1] && !!r[1].trim()).map(([k, v]) => [k, v.trim()]);
}

/** " · 2 photos" for list rows, empty when none. */
export const photoNote = (n: number | null | undefined) => (n && n > 0 ? ` · ${n} photo${n === 1 ? "" : "s"}` : "");
