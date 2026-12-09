/**
 * Per-client setting in seo_settings.config.leadWhatsApp. Either a Twilio sender + Content SID,
 * or the client's own Meta WhatsApp Cloud API number + an approved template name. The Meta token
 * lives in a Vercel env var named by tokenEnv, never in the database.
 */
export type LeadWhatsAppConfig =
  | { provider: "twilio"; from: string; contentSid: string }
  | { provider: "meta"; phoneNumberId: string; template: string; lang: string; tokenEnv: string };

export const leadWhatsAppConfig = (config: unknown): LeadWhatsAppConfig | null => {
  const c = (config as { leadWhatsApp?: Record<string, unknown> } | null)?.leadWhatsApp;
  if (!c) return null;
  const s = (k: string) => (typeof c[k] === "string" ? (c[k] as string) : "");
  if (c.provider === "meta") {
    const phoneNumberId = s("phoneNumberId"), template = s("template"), lang = s("lang") || "en", tokenEnv = s("tokenEnv");
    return /^\d{6,20}$/.test(phoneNumberId) && /^[a-z0-9_]{1,512}$/.test(template) && /^[A-Z][A-Z0-9_]{2,60}$/.test(tokenEnv) && /^[a-z]{2}(_[A-Z]{2})?$/.test(lang)
      ? { provider: "meta", phoneNumberId, template, lang, tokenEnv } : null;
  }
  const from = s("from"), contentSid = s("contentSid");
  return /^\+\d{8,15}$/.test(from) && /^HX[0-9a-f]{32}$/i.test(contentSid) ? { provider: "twilio", from, contentSid } : null;
};

export const templateFirstName = (name: string) => (name.trim().split(/\s+/)[0] || "there").slice(0, 40);
