export type Candidate = { name: string; account: string; title: string; website?: string; phone?: string };

const host = (u?: string) => {
  if (!u) return "";
  try {
    return new URL(u.includes("://") ? u : `https://${u}`).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "";
  }
};
/** Last 10 digits, so 07784 071383, +44 7784 071383 and (919) 283-1772 compare equal to their other forms. */
const digits = (p?: string) => (p ?? "").replace(/\D/g, "").slice(-10);
const norm = (s?: string) => (s ?? "").toLowerCase().replace(/&/g, "and").replace(/\b(ltd|limited|llc|inc|the)\b/g, "").replace(/[^a-z0-9]+/g, "");

/**
 * The Business Profile that belongs to a client. Website domain is the strongest signal, then phone, then name.
 * A loose name match only counts when exactly one profile fits, so two similar businesses never get crossed.
 */
export function pickLocation<T extends Candidate>(list: T[], want: { domain?: string; phone?: string; name?: string }): T | undefined {
  const d = host(want.domain);
  if (d) {
    const byDomain = list.filter((l) => host(l.website) === d);
    if (byDomain.length === 1) return byDomain[0];
  }
  const p = digits(want.phone);
  if (p.length >= 9) {
    const byPhone = list.filter((l) => digits(l.phone) === p);
    if (byPhone.length === 1) return byPhone[0];
  }
  const n = norm(want.name);
  if (n.length >= 3) {
    const exact = list.filter((l) => norm(l.title) === n);
    if (exact.length === 1) return exact[0];
    const loose = list.filter((l) => {
      const t = norm(l.title);
      return t.length >= 3 && (t.includes(n) || n.includes(t));
    });
    if (loose.length === 1) return loose[0];
  }
  return undefined;
}
