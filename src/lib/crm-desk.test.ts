import { test } from "node:test";
import assert from "node:assert/strict";
import { leadSourceOf, monthKey, toCsv } from "./crm-desk-pure";

test("first source is the earliest on record", () => {
  assert.equal(leadSourceOf({ website: "2026-12-05T10:00:00Z", missed_call: "2026-12-01T10:00:00Z" }), "missed_call");
  assert.equal(leadSourceOf({ customer: "2026-11-01T00:00:00Z", text: "2026-12-01T00:00:00Z" }), "customer");
  assert.equal(leadSourceOf({}), "other");
});

test("month key uses the client's time zone", () => {
  assert.equal(monthKey("2026-11-30T23:30:00Z", "Europe/London"), "2026-11");
  assert.equal(monthKey("2026-06-30T23:30:00Z", "Europe/London"), "2026-07");
});

test("csv quotes and defuses formulas", () => {
  const csv = toCsv(["a", "b"], [["x,y", "=SUM(A1)"], [null, 'say "hi"']]);
  assert.equal(csv, '﻿a,b\r\n"x,y",\'=SUM(A1)\r\n,"say ""hi"""\r\n');
});

import { aiScore, grade, readinessScore } from "./report-score";
test("ai score blends answers and readiness", () => {
  const r = [{ key: "a", label: "", ok: true, weight: 30, detail: "" }, { key: "b", label: "", ok: false, weight: 70, detail: "" }];
  assert.equal(readinessScore(r), 30);
  assert.equal(aiScore(null, 30), 30);
  assert.equal(aiScore({ named: 1, asked: 3 }, 30), 32);
  assert.equal(grade(80).label, "Strong");
  assert.equal(grade(10).tone, "bad");
});
