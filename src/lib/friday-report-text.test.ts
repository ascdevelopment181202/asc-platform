import { test } from "node:test";
import assert from "node:assert/strict";
import { change, fridayHeadline, leadTotal, type WeekNumbers, type WeekStats } from "./friday-report-text";

const zero: WeekNumbers = { enquiries: 0, missedCalls: 0, textedBack: 0, messages: 0, booked: 0, reviews: 0, reviewRequests: 0, visits: 0, callTaps: 0, fromSearch: 0, fromMaps: 0, fromAi: 0, fromSocial: 0 };
const stats = (cur: Partial<WeekNumbers>): WeekStats => ({ cur: { ...zero, ...cur }, prev: zero, newReviews: [], leads: [], done: [], rating: null, reviewCount: null });

test("headline lists only what happened, singular and plural", () => {
  assert.equal(fridayHeadline(stats({ enquiries: 1, textedBack: 3, reviews: 2 })), "This week: 1 quote request, 3 missed calls texted back, 2 new reviews.");
});

test("headline for a quiet week", () => {
  assert.match(fridayHeadline(stats({})), /quiet week/);
});

test("headline has no em dash and fits a WhatsApp variable", () => {
  const h = fridayHeadline(stats({ enquiries: 12, textedBack: 9, messages: 14, callTaps: 31, booked: 6, reviews: 4, visits: 420 }));
  assert.ok(!h.includes("—"));
  assert.ok(h.length < 400);
});

test("lead total and change", () => {
  assert.equal(leadTotal({ ...zero, enquiries: 2, textedBack: 1, messages: 3, callTaps: 4 }), 10);
  assert.equal(change(5, 2), "up 3 on last week");
  assert.equal(change(1, 4), "down 3 on last week");
  assert.equal(change(0, 0), "");
});
