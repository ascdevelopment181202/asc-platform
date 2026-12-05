import { test } from "node:test";
import assert from "node:assert/strict";
import { checkPhoto, leadThanksText } from "./lead-text";

test("thank-you text", () => {
  const t = leadThanksText({ customerName: "sarah jones", service: "Roof", ownerFirstName: "Paul", business: "Refresh Revive Exterior Cleaning" });
  assert.equal(t, "Hi Sarah, thanks for your roof enquiry. It's Paul from Refresh Revive, I'll be in touch shortly to sort your quote. You can reply to this text any time.");
  assert.ok(!/[—–]/.test(t));
  assert.equal(leadThanksText({ customerName: "", service: "Other", business: "Acme Ltd" }), "Hi, thanks for your enquiry. It's Acme, I'll be in touch shortly to sort your quote. You can reply to this text any time.");
});

test("photo checks look at the real bytes", () => {
  const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200)]);
  assert.equal(checkPhoto(`data:image/jpeg;base64,${jpeg.toString("base64")}`).ok, true);
  const fake = Buffer.concat([Buffer.from("<script>"), Buffer.alloc(200)]);
  assert.equal(checkPhoto(`data:image/jpeg;base64,${fake.toString("base64")}`).ok, false);
  assert.equal(checkPhoto("data:image/svg+xml;base64,AAAA").ok, false);
  assert.equal(checkPhoto(42).ok, false);
});
