import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { metaCapiConfig, metaClick, userData, stageFor, moneyValue } from "./meta-capi-pure";

const sha = (v: string) => createHash("sha256").update(v).digest("hex");

test("config parses and rejects bad values", () => {
  assert.deepEqual(metaCapiConfig({ metaCapi: { datasetId: "1234567890", tokenEnv: "META_CAPI_TOKEN_RR" } }), { datasetId: "1234567890", tokenEnv: "META_CAPI_TOKEN_RR", testCode: null });
  assert.equal(metaCapiConfig({ metaCapi: { datasetId: "abc", tokenEnv: "META_CAPI_TOKEN_RR" } }), null);
  assert.equal(metaCapiConfig({ metaCapi: { datasetId: "1234567890", tokenEnv: "lower" } }), null);
  assert.equal(metaCapiConfig(null), null);
});

test("click keeps a valid fbc, or builds one from fbclid", () => {
  assert.equal(metaClick({ fbc: "fb.1.1700000000000.AbCdEfGhIjK" }, null, null).fbc, "fb.1.1700000000000.AbCdEfGhIjK");
  assert.equal(metaClick({ fbclid: "IwAR0abcdefghij" }, null, null, 1800000000000).fbc, "fb.1.1800000000000.IwAR0abcdefghij");
  assert.equal(metaClick({ fbc: "junk" }, null, null).fbc, undefined);
  assert.equal(metaClick({ fbp: "fb.1.1700000000000.123456789" }, "1.2.3.4", "UA").fbp, "fb.1.1700000000000.123456789");
  assert.equal(metaClick({ event_id: "bad id!" }, null, null).eventId, undefined);
});

test("user data is normalised then hashed", () => {
  const u = userData({ email: " Jo@Example.com ", phoneE164: "+447700900123", name: "Jo Bloggs Smith", postcode: "BL1 2QE", country: "GB", leadId: "1234567890123", click: { fbc: "fb.1.1.x", ip: "1.2.3.4", ua: "UA" }, withBrowser: false });
  assert.deepEqual(u.em, [sha("jo@example.com")]);
  assert.deepEqual(u.ph, [sha("447700900123")]);
  assert.deepEqual(u.fn, [sha("jo")]);
  assert.deepEqual(u.ln, [sha("smith")]);
  assert.deepEqual(u.zp, [sha("bl12qe")]);
  assert.deepEqual(u.country, [sha("gb")]);
  assert.equal(u.lead_id, 1234567890123);
  assert.equal(u.fbc, "fb.1.1.x");
  assert.equal(u.client_ip_address, undefined);
  assert.equal(userData({ click: { ip: "1.2.3.4", ua: "UA" }, withBrowser: true }).client_ip_address, "1.2.3.4");
});

test("Monday stages map to events", () => {
  assert.equal(stageFor("New enquiries"), null);
  assert.equal(stageFor("Active inquiries"), "Contact");
  assert.equal(stageFor("Quoted"), "Quoted");
  assert.equal(stageFor("Booked in"), "Schedule");
  assert.equal(stageFor("Scheduled"), "Schedule");
  assert.equal(stageFor("Jobs completed"), "Purchase");
  assert.equal(stageFor("Jobs lost"), "LeadLost");
  assert.equal(stageFor("Not interested / no reply"), "LeadLost");
  assert.equal(stageFor("Unqualified"), "LeadLost");
  assert.equal(stageFor("Something else"), null);
});

test("money values", () => {
  assert.equal(moneyValue("£595"), 595);
  assert.equal(moneyValue("1,250.50"), 1250.5);
  assert.equal(moneyValue(""), null);
  assert.equal(moneyValue("0"), null);
});
