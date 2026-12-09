import { test } from "node:test";
import assert from "node:assert/strict";
import { leadWhatsAppConfig, templateFirstName } from "./lead-whatsapp-config";

test("twilio config still parses", () => {
  assert.deepEqual(leadWhatsAppConfig({ leadWhatsApp: { from: "+447000000000", contentSid: "HX" + "a".repeat(32) } }), { provider: "twilio", from: "+447000000000", contentSid: "HX" + "a".repeat(32) });
});
test("meta config parses and rejects bad values", () => {
  assert.deepEqual(leadWhatsAppConfig({ leadWhatsApp: { provider: "meta", phoneNumberId: "1592228627298372", template: "enquiry_received", lang: "en", tokenEnv: "META_WA_TOKEN_RR" } }), { provider: "meta", phoneNumberId: "1592228627298372", template: "enquiry_received", lang: "en", tokenEnv: "META_WA_TOKEN_RR" });
  assert.equal(leadWhatsAppConfig({ leadWhatsApp: { provider: "meta", phoneNumberId: "x", template: "t", tokenEnv: "T_OK" } }), null);
  assert.equal(leadWhatsAppConfig({}), null);
});
test("first name", () => {
  assert.equal(templateFirstName("  Sarah Jones "), "Sarah");
  assert.equal(templateFirstName(""), "there");
});
