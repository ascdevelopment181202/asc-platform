// Pure helpers for website leads. No I/O, safe to test.

/** "roof cleaning" style phrase for the thank-you text, or null when the service is vague. */
function servicePhrase(service: string): string | null {
  const s = service.trim().toLowerCase();
  if (!s || /^(other|not sure|general|enquiry|quote)$/.test(s)) return null;
  return s.replace(/\s+/g, " ").slice(0, 40);
}

/**
 * The instant text a customer gets after sending the quote form. Plain characters only (one SMS segment where possible).
 * e.g. "Hi Sarah, thanks for your roof enquiry. It's Paul from Refresh Revive, I'll be in touch shortly to sort your quote. You can reply to this text any time."
 */
export function leadThanksText(p: { customerName: string; service?: string | null; ownerFirstName?: string | null; business: string }): string {
  const first = (p.customerName.trim().split(/\s+/)[0] || "").replace(/[^A-Za-z'-]/g, "").slice(0, 20);
  const hi = first ? `Hi ${first[0].toUpperCase()}${first.slice(1)}` : "Hi";
  const what = p.service ? servicePhrase(p.service) : null;
  const shortBiz = p.business.replace(/\s+(exterior cleaning|cleaning services?|ltd|limited)$/i, "").trim() || p.business;
  const who = p.ownerFirstName ? `It's ${p.ownerFirstName} from ${shortBiz}` : `It's ${shortBiz}`;
  return `${hi}, thanks for your ${what ? `${what} ` : ""}enquiry. ${who}, I'll be in touch shortly to sort your quote. You can reply to this text any time.`;
}

export type PhotoCheck = { ok: true; bytes: Buffer; type: "image/jpeg" | "image/png" | "image/webp" } | { ok: false };

/** A data: URL photo from the form, checked by its real bytes (not just the label). Max 3 MB. */
export function checkPhoto(dataUrl: unknown): PhotoCheck {
  if (typeof dataUrl !== "string") return { ok: false };
  const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl.slice(0, 5_000_000));
  if (!m) return { ok: false };
  const bytes = Buffer.from(m[2], "base64");
  if (bytes.length < 100 || bytes.length > 3_000_000) return { ok: false };
  const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const isPng = bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const isWebp = bytes.subarray(0, 4).toString("ascii") === "RIFF" && bytes.subarray(8, 12).toString("ascii") === "WEBP";
  if (isJpeg) return { ok: true, bytes, type: "image/jpeg" };
  if (isPng) return { ok: true, bytes, type: "image/png" };
  if (isWebp) return { ok: true, bytes, type: "image/webp" };
  return { ok: false };
}
