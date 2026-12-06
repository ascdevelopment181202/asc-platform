import { test } from "node:test";
import assert from "node:assert/strict";
import { enquiryFacts, pageLabel, photoNote } from "./enquiry-pure";

test("page labels read like English", () => {
  assert.equal(pageLabel("/"), "Home page");
  assert.equal(pageLabel(""), null);
  assert.equal(pageLabel("/roof-cleaning-bolton"), "Roof cleaning bolton page");
  assert.equal(pageLabel("/exterior-cleaning-horwich/?utm=x"), "Exterior cleaning horwich page");
  assert.equal(pageLabel("/index.html"), "Home page");
});

test("facts skip empty answers and keep the order", () => {
  const f = enquiryFacts({ name: " Sarah ", phone: "07700 900123", email: "", postcode: "BL1 2QE", service: "Roof", source_path: "/" });
  assert.deepEqual(f, [["Service", "Roof"], ["Postcode", "BL1 2QE"], ["Name", "Sarah"], ["Phone", "07700 900123"], ["Sent from", "Home page"]]);
});

test("photo note", () => {
  assert.equal(photoNote(0), "");
  assert.equal(photoNote(null), "");
  assert.equal(photoNote(1), " · 1 photo");
  assert.equal(photoNote(3), " · 3 photos");
});
