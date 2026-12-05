import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "crypto";
import { channelLabel, parseSocialKey, pickPages, socialKey, validMetaSignature } from "./meta-pure";

test("social keys round-trip", () => {
  assert.equal(socialKey("messenger", "123"), "fb:123");
  assert.equal(socialKey("instagram", "9"), "ig:9");
  assert.deepEqual(parseSocialKey("fb:123"), { channel: "messenger", id: "123" });
  assert.deepEqual(parseSocialKey("ig:9"), { channel: "instagram", id: "9" });
  assert.equal(parseSocialKey("+447700900123"), null);
  assert.equal(channelLabel("messenger"), "Facebook");
  assert.equal(channelLabel("sms"), "Text");
});

test("webhook signature", () => {
  const body = '{"object":"page"}';
  const sig = "sha256=" + createHmac("sha256", "s3cret").update(body).digest("hex");
  assert.equal(validMetaSignature(body, sig, "s3cret"), true);
  assert.equal(validMetaSignature(body + " ", sig, "s3cret"), false);
  assert.equal(validMetaSignature(body, sig, "other"), false);
  assert.equal(validMetaSignature(body, null, "s3cret"), false);
  assert.equal(validMetaSignature(body, "sha256=zz", "s3cret"), false);
});

test("picks the client's Page, not the agency's", () => {
  const pages = [{ name: "ASC Development" }, { name: "Refresh Revive Exterior Cleaning" }];
  assert.deepEqual(pickPages(pages, "Refresh Revive Exterior Cleaning").map((p) => p.name), ["Refresh Revive Exterior Cleaning"]);
  assert.deepEqual(pickPages([{ name: "Some Page" }], "Refresh Revive"), [{ name: "Some Page" }]);
  assert.deepEqual(pickPages(pages, "Totally Different Ltd"), []);
});
