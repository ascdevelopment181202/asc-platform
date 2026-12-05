import { test } from "node:test";
import assert from "node:assert/strict";
import { categoryPageGaps, covered, napGaps, phoneForms, postcodeOf, serviceFromCategory } from "./site";

test("phoneForms covers national and international UK formats", () => {
  assert.deepEqual(phoneForms("+44 7775 900145").sort(), ["07775900145", "447775900145"]);
  assert.deepEqual(phoneForms("01204 123456").sort(), ["01204123456", "441204123456"]);
  assert.deepEqual(phoneForms("+1 (919) 555-0100", "US").sort(), ["19195550100", "9195550100"]);
});

test("postcodeOf finds UK postcodes and US zips", () => {
  assert.equal(postcodeOf("108 Houstead Rd, Darnall, Sheffield S9 4DA"), "S94DA");
  assert.equal(postcodeOf("Unit 5, Nelson Mill, Bolton BL1 2QE"), "BL12QE");
  assert.equal(postcodeOf("12 Main St, Raleigh, NC 27601", "US"), "27601");
  assert.equal(postcodeOf("No postcode here"), null);
});

test("napGaps lists only what the page is missing", () => {
  const profile = { name: "P I C Driveways", phone: "+447775900145", address: "108 Houstead Rd, Sheffield S9 4DA" };
  const good = `<footer>P.I.C Driveways · <a href="tel:07775900145">07775 900145</a> · Sheffield S9 4DA</footer>`;
  assert.deepEqual(napGaps(profile, good), []);
  const bad = `<footer>PIC Driveways Ltd · call 0114 000 0000 · Sheffield</footer>`;
  assert.deepEqual(napGaps(profile, bad).map((g) => g.label), ["Phone", "Address"]);
  // a phone number only in a script doesn't count
  assert.deepEqual(napGaps(profile, `<script>var t="07775900145"</script>P I C Driveways S9 4DA`).map((g) => g.label), ["Phone"]);
});

test("serviceFromCategory strips generic words", () => {
  assert.equal(serviceFromCategory("Pressure washing service"), "Pressure washing");
  assert.equal(serviceFromCategory("Paving contractor"), "Paving");
  assert.equal(serviceFromCategory("General Contractor"), null);
});

test("covered matches paths or listed services loosely", () => {
  assert.equal(covered("Paving", ["/block-paving-sheffield"], []), true);
  assert.equal(covered("Gutter cleaning", [], ["gutter, fascia and soffit cleaning"]), true);
  assert.equal(covered("Pressure washing", ["/", "/roof-cleaning"], ["roof cleaning"]), false);
});

test("categoryPageGaps only suggests real categories with no page", () => {
  const profile = { name: "X", category: "Gutter Cleaning Service", additionalCategories: ["Pressure washing service", "General Contractor"] };
  assert.deepEqual(categoryPageGaps(profile, ["/", "/roof-cleaning-bolton"], ["gutter, fascia and soffit cleaning"]), ["Pressure washing"]);
});
