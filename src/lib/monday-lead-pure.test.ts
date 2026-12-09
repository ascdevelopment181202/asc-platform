import { test } from "node:test";
import assert from "node:assert/strict";
import { isMetaLead, metaLeadPing, type MondayItem } from "./monday-lead-pure";

const item = (cols: Record<string, string>): MondayItem => ({ id: "9", name: "K Gardiner", board: { id: "5" }, column_values: Object.entries(cols).map(([title, text], i) => ({ id: `c${i}`, text, column: { title } })) });

test("detects Meta leads, skips website leads", () => {
  assert.equal(isMetaLead(item({ "Lead source": "Meta" })), true);
  assert.equal(isMetaLead(item({ "Lead source": "", "Meta Lead ID": "2432841460820218" })), true);
  assert.equal(isMetaLead(item({ "Lead source": "Website" })), false);
});
test("builds the alert with a WhatsApp link", () => {
  const p = metaLeadPing(item({ "Lead source": "Meta", Phone: "+447737063288", "Service Required": "Roof Moss", Postcode: "M46 9BL" }), "x.monday.com");
  assert.equal(p.title, "New Facebook lead: K Gardiner");
  assert.equal(p.body, "Roof Moss · M46 9BL · +447737063288");
  assert.equal(p.url, "https://wa.me/447737063288");
  assert.match(metaLeadPing(item({}), "x.monday.com").url, /x\.monday\.com\/boards\/5\/pulses\/9/);
});
