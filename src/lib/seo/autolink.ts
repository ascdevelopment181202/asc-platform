import "server-only";
import { db, type Client } from "@/lib/supabase";
import { gapi, listSearchConsoleSites } from "@/lib/google";
import { googleEnabled } from "@/lib/env";
import { clientLabel } from "@/lib/clients";
import { allSettings, kvSet, saveConfig } from "./store";
import { matchProperty } from "./setup";
import { pickLocation, type Candidate } from "./autolink-match";

const INFO = "https://mybusinessbusinessinformation.googleapis.com/v1";

/** Every profile the connected Google account manages, with what we need to match it to a client. */
async function allLocations(): Promise<Candidate[]> {
  const accounts = await gapi<{ accounts?: { name: string }[] }>("https://mybusinessaccountmanagement.googleapis.com/v1/accounts?pageSize=20");
  const out: Candidate[] = [];
  for (const a of accounts.accounts ?? []) {
    let pageToken = "";
    do {
      const r = await gapi<{ locations?: { name: string; title: string; websiteUri?: string; phoneNumbers?: { primaryPhone?: string } }[]; nextPageToken?: string }>(
        `${INFO}/${a.name}/locations?readMask=name,title,websiteUri,phoneNumbers&pageSize=100${pageToken ? `&pageToken=${pageToken}` : ""}`,
      );
      for (const l of r.locations ?? []) out.push({ name: l.name, account: a.name, title: l.title, website: l.websiteUri, phone: l.phoneNumbers?.primaryPhone });
      pageToken = r.nextPageToken ?? "";
    } while (pageToken);
  }
  return out;
}

export type LinkResult = { linked: string[]; unmatched: string[]; profiles: number; properties: number; error?: string };

/**
 * Links each client to its Search Console property and Business Profile without anyone picking from a list.
 * Matches on domain first, then phone, then name. Never overwrites a choice already made.
 * Runs straight after Google is connected and once a day, so a profile shared later is picked up on its own.
 */
export async function autoLink(): Promise<LinkResult> {
  const res: LinkResult = { linked: [], unmatched: [], profiles: 0, properties: 0 };
  if (!googleEnabled()) return { ...res, error: "Google isn't set up." };
  let properties: string[] = [];
  let locations: Candidate[] = [];
  const errors: string[] = [];
  await Promise.all([
    listSearchConsoleSites().then((p) => (properties = p)).catch((e) => errors.push(`Search Console: ${e instanceof Error ? e.message : e}`)),
    allLocations().then((l) => (locations = l)).catch((e) => errors.push(`Business Profile: ${e instanceof Error ? e.message : e}`)),
  ]);
  res.profiles = locations.length;
  res.properties = properties.length;
  if (errors.length) res.error = errors.join(" ");

  const settings = await allSettings();
  const { data: clients } = await db().from("clients").select("*").in("id", settings.map((s) => s.client_id)).returns<Client[]>();
  const byId = new Map((clients ?? []).map((c) => [c.id, c]));
  const taken = new Set(settings.map((s) => s.config.gbpLocation).filter(Boolean));

  for (const s of settings) {
    const c = byId.get(s.client_id);
    if (!c || c.status === "cancelled") continue;
    const cfg = s.config;
    const patch: Record<string, string> = {};
    if (!cfg.gscProperty && properties.length) {
      const p = matchProperty(properties, cfg.domain);
      if (p) patch.gscProperty = p;
    }
    if (!cfg.gbpLocation && locations.length) {
      const known = c.gbp_location ?? undefined;
      const hit = known ? locations.find((l) => l.name === known) : pickLocation(locations.filter((l) => !taken.has(l.name)), { domain: cfg.domain, phone: cfg.facts?.phone ?? c.phone ?? undefined, name: cfg.facts?.businessName ?? c.business_name ?? undefined });
      if (hit) {
        patch.gbpLocation = hit.name;
        patch.gbpAccount = hit.account;
        taken.add(hit.name);
      }
    }
    const name = clientLabel(c);
    if (Object.keys(patch).length) {
      await saveConfig(s.client_id, patch);
      // Reviews read the client record, so keep it in step.
      if (patch.gbpLocation && !c.gbp_location) await db().from("clients").update({ gbp_location: patch.gbpLocation, gbp_title: locations.find((l) => l.name === patch.gbpLocation)?.title ?? null }).eq("id", c.id);
      // Run the client again today with the new data instead of waiting for tomorrow.
      await db().from("seo_settings").update({ last_run_on: null, run_claimed_at: null }).eq("client_id", s.client_id);
      res.linked.push(`${name}: ${[patch.gscProperty && "Search Console", patch.gbpLocation && "Business Profile"].filter(Boolean).join(" and ")}`);
    }
    if (!(cfg.gscProperty || patch.gscProperty) || !(cfg.gbpLocation || patch.gbpLocation)) res.unmatched.push(`${name}: ${[!(cfg.gscProperty || patch.gscProperty) && "Search Console", !(cfg.gbpLocation || patch.gbpLocation) && "Business Profile"].filter(Boolean).join(" and ")} not found`);
  }
  await kvSet("autolink:last", { at: new Date().toISOString(), ...res });
  return res;
}
