import "server-only";
import { get } from "@/lib/seo/crawl";
import { parseHtml } from "@/lib/seo/onsite";
import { getSettings, upsertFindings } from "@/lib/seo/store";
import type { Finding, SeoConfig } from "@/lib/seo/types";
import { valueOf } from "@/lib/seo/value";
import { categoryPageGaps, napGaps } from "./site";
import { clientGbp } from "./view";

/**
 * Turns what the Google Profile scan found into SEO inbox items that change the website,
 * so one approval in the SEO inbox fixes it (the autopilot writes, commits and deploys).
 *
 * - gbp_nap_site: the site's name, address or phone don't match the Google profile.
 * - new_page: a service the profile's categories name has no page. Same kind and key as the
 *   SEO autopilot's own page gaps, so the two never duplicate each other.
 */

const slug = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

function finding(cfg: SeoConfig, f: Omit<Finding, "detail"> & { why: string; numbers?: { label: string; value: string }[]; page: string; gain: { clicks?: number; calls?: number }; assume: string; confidence: "High" | "Medium" | "Low"; effort?: "1 click" | "5 min manual" | "30 min manual" }): Finding {
  const v = valueOf(f.gain, cfg, [{ label: f.assume, value: "estimate", assumed: true }]);
  const links = cfg.domain ? [{ label: "Live page", url: `https://${cfg.domain}${f.page === "/" ? "" : f.page}` }] : [];
  return {
    kind: f.kind,
    type: f.type,
    dedupe: f.dedupe,
    summary: f.summary,
    detail: { evidence: { why: f.why, numbers: f.numbers, page: f.page }, gain: { ...f.gain, gbp: Math.round(v.gbp) }, chain: v.chain, confidence: f.confidence, effort: f.effort ?? "1 click", risk: "Low", undoable: true, links },
    draft: f.draft,
  };
}

export async function gbpSiteFindings(clientId: string): Promise<{ added: number; resolved: number } | null> {
  const s = await getSettings(clientId);
  if (!s?.enabled || !s.config.domain) return null;
  const cfg = s.config;
  const v = await clientGbp(clientId);
  if (!v?.profile) return null;
  const home = await get(`https://${cfg.domain}`);
  if (home.status !== 200) return null;
  const country = cfg.country ?? "GB";
  const audit = parseHtml(home.url, home.text);
  const findings: Finding[] = [];

  const gaps = napGaps(v.profile, home.text, country);
  if (gaps.length) {
    findings.push(finding(cfg, {
      kind: "gbp_nap_site",
      type: "Technical",
      dedupe: "gbp_nap_site",
      summary: `Make the website's ${gaps.map((g) => g.label.toLowerCase()).join(", ")} match the Google profile.`,
      why: `Google trusts a business more when its website shows exactly the same name, address and phone as its Business Profile. The home page doesn't show: ${gaps.map((g) => `${g.label.toLowerCase()} "${g.profile}"`).join("; ")}.`,
      numbers: gaps.map((g) => ({ label: `${g.label} on Google`, value: g.profile })),
      page: "/",
      gain: { calls: 1 },
      assume: "Consistent details help the Maps ranking a little",
      confidence: "Medium",
      draft: { target: "site", page: "/", needsAi: true },
    }));
  }

  const town = cfg.towns?.[0];
  if (town) {
    const paths = [...new Set([audit.path, ...audit.links].map((p) => p.toLowerCase()))];
    for (const service of categoryPageGaps(v.profile, paths, cfg.services ?? [])) {
      const page = `/${slug(service)}-${slug(town)}`;
      findings.push(finding(cfg, {
        kind: "new_page",
        type: "Content",
        dedupe: `new_page:${slug(service)}-${slug(town)}`,
        summary: `Create a ${service} in ${town} page: there isn't one.`,
        why: `"${service}" is one of the categories on the Google Business Profile, but no page on the website is about it. A matching page backs up the category, which helps the profile rank for those searches.`,
        page,
        gain: { clicks: 6 },
        assume: "Typical for a new service page",
        confidence: "Low",
        draft: { target: "site", page, needsAi: true },
      }));
    }
  }

  // Only the NAP item is resolved automatically when it's fixed. Page items share a kind with the
  // SEO autopilot's own detector, which resolves them itself.
  return upsertFindings(clientId, findings, cfg, ["gbp_nap_site"]);
}
