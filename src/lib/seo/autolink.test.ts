// Run with: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { pickLocation } from "./autolink-match";

const list = [
  { name: "locations/1", account: "accounts/9", title: "P.I.C Driveways", website: "https://www.picdriveways.co.uk/", phone: "0114 555 0101" },
  { name: "locations/2", account: "accounts/9", title: "Family First Canine", website: "https://familyfirstcanine.com", phone: "+44 7700 900123" },
  { name: "locations/3", account: "accounts/9", title: "Refresh Revive Exterior Cleaning", phone: "01204 555777" },
];

test("matches on website domain, ignoring www and the path", () => {
  assert.equal(pickLocation(list, { domain: "picdriveways.co.uk" })?.name, "locations/1");
});
test("matches on phone in any format", () => {
  assert.equal(pickLocation(list, { phone: "07700 900123" })?.name, "locations/2");
});
test("matches on name, loosely, when only one fits", () => {
  assert.equal(pickLocation(list, { name: "Refresh Revive" })?.name, "locations/3");
  assert.equal(pickLocation(list, { name: "PIC Driveways Ltd" })?.name, "locations/1");
});
test("refuses to guess between two similar names", () => {
  const twins = [...list, { name: "locations/4", account: "accounts/9", title: "Refresh Revive Window Cleaning" }];
  assert.equal(pickLocation(twins, { name: "Refresh Revive" }), undefined);
});
