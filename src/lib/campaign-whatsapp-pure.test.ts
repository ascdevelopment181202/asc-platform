import { test } from "node:test";
import assert from "node:assert/strict";
import { campaignWhatsAppConfig, estimateCostGbp, isWhatsAppStop, sendSlots, waToE164 } from "./campaign-whatsapp-pure";

const ukHour = (d: Date) => Number(d.toLocaleString("en-GB", { timeZone: "Europe/London", hour: "2-digit", hour12: false }));
const ukDay = (d: Date) => d.toLocaleDateString("en-GB", { timeZone: "Europe/London", weekday: "short" });

test("campaign WhatsApp config is read from its own key", () => {
  const meta = { campaignWhatsApp: { provider: "meta", phoneNumberId: "123456789012", template: "past_customer_offer", lang: "en_GB", tokenEnv: "META_WA_TOKEN_SM" } };
  assert.equal(campaignWhatsAppConfig(meta)?.provider, "meta");
  assert.equal(campaignWhatsAppConfig({ leadWhatsApp: meta.campaignWhatsApp }), null);
  assert.equal(campaignWhatsAppConfig(null), null);
});

test("send slots stay inside Mon to Sat, 9am to 7pm UK", () => {
  const slots = sendSlots(new Date("2026-12-19T21:30:00Z"), 3000, 100); // Saturday night
  assert.equal(slots.length, 3000);
  for (const s of slots) {
    assert.ok(ukHour(s) >= 9 && ukHour(s) < 19, s.toISOString());
    assert.notEqual(ukDay(s), "Sun");
  }
  assert.equal(slots[0].toISOString(), "2026-12-21T09:00:00.000Z"); // skips Sunday, starts Monday 9am
  assert.ok(slots[1].getTime() - slots[0].getTime() === 36_000); // 100 an hour
});

test("cost estimate and stop words", () => {
  assert.equal(estimateCostGbp(3000), 150.5);
  assert.equal(isWhatsAppStop("Stop promotions"), true);
  assert.equal(isWhatsAppStop("STOP!"), true);
  assert.equal(isWhatsAppStop("can you stop by tuesday"), false);
  assert.equal(waToE164("447700900123"), "+447700900123");
});
