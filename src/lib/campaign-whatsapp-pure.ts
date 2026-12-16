import { leadWhatsAppConfig, type LeadWhatsAppConfig } from "./lead-whatsapp-config";

/**
 * Per-client WhatsApp campaign sender, in seo_settings.config.campaignWhatsApp, same shape as leadWhatsApp:
 *   { provider: "meta", phoneNumberId, template, lang, tokenEnv }  or  { provider: "twilio", from, contentSid }.
 * The template must be an APPROVED Meta marketing template whose body uses {{1}} for the first name
 * (Twilio templates also get {{2}} for the business name).
 */
export const campaignWhatsAppConfig = (config: unknown): LeadWhatsAppConfig | null =>
  leadWhatsAppConfig({ leadWhatsApp: (config as { campaignWhatsApp?: unknown } | null)?.campaignWhatsApp });

/** Meta's published UK marketing rate per delivered message (USD, Nov 2026). Shown as an estimate only. */
export const UK_MARKETING_USD = 0.0635;
export const USD_TO_GBP = 0.79;
export const estimateCostGbp = (recipients: number) => Math.round(recipients * UK_MARKETING_USD * USD_TO_GBP * 100) / 100;

const ukHour = (d: Date) => Number(d.toLocaleString("en-GB", { timeZone: "Europe/London", hour: "2-digit", hour12: false }));
const ukDay = (d: Date) => d.toLocaleDateString("en-GB", { timeZone: "Europe/London", weekday: "short" });

/**
 * Send times for n messages at perHour, only Monday to Saturday between 9am and 7pm UK time,
 * starting no earlier than `from`. Spreads the send so the number's quality rating isn't hit by a burst.
 */
export function sendSlots(from: Date, n: number, perHour: number, startHour = 9, endHour = 19): Date[] {
  const gap = Math.max(1, Math.floor(3600_000 / Math.max(1, perHour)));
  const out: Date[] = [];
  let t = new Date(Math.ceil(from.getTime() / 60_000) * 60_000);
  while (out.length < n) {
    const h = ukHour(t);
    if (ukDay(t) === "Sun" || h < startHour || h >= endHour) {
      t = new Date(t.getTime() + 15 * 60_000); // step forward until the window opens
      t = new Date(Math.floor(t.getTime() / (15 * 60_000)) * 15 * 60_000);
      continue;
    }
    out.push(t);
    t = new Date(t.getTime() + gap);
  }
  return out;
}

const STOP = new Set(["stop", "stop promotions", "unsubscribe", "opt out", "optout", "remove me", "stopall", "cancel", "end", "quit"]);
/** True when an inbound WhatsApp text or quick-reply button means "stop sending me these". */
export const isWhatsAppStop = (text: string) => STOP.has(text.trim().toLowerCase().replace(/[.!]+$/, ""));

/** "+447700900123" from a WhatsApp "from" field ("447700900123"). */
export const waToE164 = (from: string) => (from.startsWith("+") ? from : `+${from.replace(/\D/g, "")}`);
