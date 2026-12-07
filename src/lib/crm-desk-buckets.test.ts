import { test } from "node:test";
import assert from "node:assert/strict";
import { bucketLeads, changeLabel } from "./crm-desk-pure";

const now = new Date("2026-12-07T12:00:00Z");

test("one bucket per day, empty days kept", () => {
  const b = bucketLeads([{ at: "2026-12-07T09:00:00Z", source: "website" }, { at: "2026-12-05T09:00:00Z", source: "missed_call" }, { at: "2026-12-07T10:00:00Z", source: "website" }], 7, "Europe/London", now);
  assert.equal(b.length, 7);
  assert.equal(b[6].total, 2);
  assert.equal(b[6].bySource.website, 2);
  assert.equal(b[4].bySource.missed_call, 1);
  assert.equal(b[5].total, 0);
});

test("weekly past 31 days, older leads dropped", () => {
  const b = bucketLeads([{ at: "2026-12-06T09:00:00Z", source: "text" }, { at: "2025-01-01T09:00:00Z", source: "text" }], 90, "Europe/London", now);
  assert.equal(b.length, 13);
  assert.equal(b[12].total, 1);
  assert.equal(b.reduce((n, x) => n + x.total, 0), 1);
});

test("period change labels", () => {
  assert.deepEqual(changeLabel(15, 10), { up: true, text: "+50%" });
  assert.deepEqual(changeLabel(5, 10), { up: false, text: "-50%" });
  assert.deepEqual(changeLabel(3, 0), { up: true, text: "New" });
  assert.equal(changeLabel(0, 0), null);
});
