import { test } from "node:test";
import assert from "node:assert/strict";
import { normaliseLead } from "./lead-normalise";

test("quiz payload from a landing page keeps every answer", () => {
  const l = normaliseLead({ source: "Roof quiz (website)", postcode: "BL6 5AB", owner: "Yes", in_area: "Yes", area_note: "", house_type: "Semi-detached", timing: "As soon as possible", name: "Jo Bloggs", phone: "07700 900123", email: "jo@example.com", street: "Lee Lane", page_url: "https://quote.example.co.uk/roof-cleaning-bolton?gclid=x", gclid: "abc", gbraid: "", t: "f38cd05724d94a40" });
  assert.equal(l.name, "Jo Bloggs");
  assert.equal(l.service, "Roof quiz");
  assert.equal(l.path, "/roof-cleaning-bolton");
  assert.equal(l.t, "f38cd05724d94a40");
  assert.match(l.message!, /Property: Semi-detached/);
  assert.match(l.message!, /When: As soon as possible/);
  assert.match(l.message!, /Came from an ad \(gclid\)/);
  assert.doesNotMatch(l.message!, /Area note/);
});

test("our own form passes straight through", () => {
  const l = normaliseLead({ t: "f38cd05724d94a40", name: "A", phone: "1", service: "Gutters", message: "hi", path: "/" });
  assert.equal(l.service, "Gutters");
  assert.equal(l.message, "hi");
  assert.equal(l.path, "/");
});
