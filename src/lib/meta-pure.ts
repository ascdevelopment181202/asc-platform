// Pure helpers for Messenger and Instagram. No I/O, safe to test.
import { createHmac, timingSafeEqual } from "crypto";

export type SocialChannel = "messenger" | "instagram";

/** The contacts.phone key for someone who messaged on Facebook or Instagram. */
export const socialKey = (channel: SocialChannel, id: string) => `${channel === "messenger" ? "fb" : "ig"}:${id}`;
export function parseSocialKey(phone: string | null | undefined): { channel: SocialChannel; id: string } | null {
  const m = /^(fb|ig):(.+)$/.exec(phone ?? "");
  return m ? { channel: m[1] === "fb" ? "messenger" : "instagram", id: m[2] } : null;
}
export const channelLabel = (ch: string | null | undefined) => (ch === "messenger" ? "Facebook" : ch === "instagram" ? "Instagram" : "Text");

/** Meta signs every webhook with the app secret (X-Hub-Signature-256: sha256=<hex>). */
export function validMetaSignature(raw: string, header: string | null, secret: string): boolean {
  if (!header?.startsWith("sha256=")) return false;
  const want = createHmac("sha256", secret).update(raw, "utf8").digest();
  const got = Buffer.from(header.slice(7), "hex");
  return got.length === want.length && timingSafeEqual(got, want);
}

/** Facebook hands back every Page the person manages; keep the ones that look like this client's. */
export function pickPages<T extends { name: string }>(all: T[], businessName: string): T[] {
  const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((w) => w.length > 3 && !["cleaning", "services", "limited", "exterior"].includes(w));
  const want = new Set(words(businessName));
  const hits = all.filter((p) => words(p.name).some((w) => want.has(w)));
  return hits.length ? hits : all.length === 1 ? all : [];
}
