import { test } from "node:test";
import assert from "node:assert/strict";
import { appendMessage, chaseMessage, cleanAiRead, firstMessage, freshReply, leadFlowConfig, mergeMissing, ownerAlert, parseFrom, pickBrochure, ruleCheck, stageFor, sweepAction } from "./lead-flow-pure";

const BROCHURES = [
  { key: "hotel", label: "Hotels", url: "https://example.com/hotel.pdf", keywords: ["hotel", "rooms", "guest", "hilton", "ihg"] },
  { key: "care_home", label: "Care homes", url: "https://example.com/care.pdf", keywords: ["care home", "residents", "nursing"] },
  { key: "homeowner", label: "Homeowners", url: "https://example.com/home.pdf", keywords: ["my bath", "my house", "kitchen"] },
];

test("config: off by default, malformed bits dropped", () => {
  assert.equal(leadFlowConfig(null).enabled, false);
  const c = leadFlowConfig({ leadFlow: { enabled: true, brochures: [...BROCHURES, { key: "x", label: "Bad", url: "http://insecure" }], defaultBrochure: "homeowner", chaseDays: [5, 2, 2, 99], sweepHour: 30, required: ["photos", "nonsense"] } });
  assert.equal(c.enabled, true);
  assert.equal(c.brochures.length, 3);
  assert.equal(c.defaultBrochure, "homeowner");
  assert.deepEqual(c.chaseDays, [2, 5]);
  assert.equal(c.sweepHour, 7);
  assert.deepEqual(c.required, ["photos"]);
});

test("brochure: best keyword match, then default", () => {
  assert.equal(pickBrochure("We're a 120 room hotel in Bolton, guest baths chipped", BROCHURES)?.key, "hotel");
  assert.equal(pickBrochure("Our care home has 30 residents", BROCHURES)?.key, "care_home");
  assert.equal(pickBrochure("chip in enamel", BROCHURES, "homeowner")?.key, "homeowner");
  assert.equal(pickBrochure("chip in enamel", BROCHURES), null);
});

test("rule check finds what's plainly there", () => {
  const r = ruleCheck({ message: "Chip in my bath, about 2cm. 14 Elm Road, Bolton BL1 4QR", photoCount: 0 }, ["address", "photos", "sizes", "surface"]);
  assert.deepEqual(r.missing, ["photos"]);
  const r2 = ruleCheck({ message: "Can you help with a damaged item please", photoCount: 2 }, ["address", "photos", "sizes", "surface"]);
  assert.deepEqual(r2.missing, ["address", "sizes", "surface"]);
  const r3 = ruleCheck({ message: "need 2 shower trays doing", postcode: "M1 1AE", photoCount: 1 }, ["address", "photos", "sizes", "surface"]);
  assert.deepEqual(r3.missing, []);
});

test("Claude's read is cleaned and merged, but can't invent photos", () => {
  const ai = cleanAiRead({ industry: "Hotel", surface: "acrylic bath", sizes: "none", postcode: "bl1 4qr", missing: ["photos", "sizes", "bogus"], ask: "Could you send a photo — please" }, ["hotel", "care_home"]);
  assert.equal(ai?.industry, "hotel");
  assert.equal(ai?.sizes, null);
  assert.equal(ai?.postcode, "BL1 4QR");
  assert.deepEqual(ai?.missing, ["photos", "sizes"]);
  assert.ok(!ai?.ask?.includes("—"));
  const rule = ruleCheck({ message: "help please", photoCount: 0 }, ["address", "photos", "sizes", "surface"]);
  assert.deepEqual(mergeMissing(rule, ai, ["address", "photos", "sizes", "surface"]), ["photos", "sizes"]);
  assert.deepEqual(mergeMissing(rule, null, ["address", "photos", "sizes", "surface"]), ["address", "photos", "sizes", "surface"]);
  assert.equal(stageFor([]), "ready_to_quote");
  assert.equal(stageFor(["photos"]), "needs_info");
});

test("first message: brochure plus exactly what's missing, no em dashes", () => {
  const t = firstMessage({ name: "sarah jones", business: "Surface Magic", signOff: "Paul, Surface Magic", brochure: BROCHURES[0], missing: ["photos", "sizes"], channel: "text" });
  assert.match(t, /^Hi Sarah,/);
  assert.match(t, /photos/);
  assert.match(t, /hotel\.pdf/);
  assert.ok(!/[—–]/.test(t));
  const e = firstMessage({ name: null, business: "Surface Magic", signOff: "", brochure: null, missing: [], channel: "email" });
  assert.match(e, /everything we need/);
});

test("chase messages get shorter and sign off", () => {
  assert.match(chaseMessage({ name: "Tom", business: "Surface Magic", signOff: "Paul", missing: ["photos"], n: 1, channel: "text" }), /following up/);
  assert.match(chaseMessage({ name: "Tom", business: "Surface Magic", signOff: "Paul", missing: ["photos", "address"], n: 2, channel: "text" }), /last nudge/);
});

test("sweep: chase on day 2 and 5, hand off on day 6", () => {
  const asked = "2026-12-01T09:00:00Z";
  const at = (d: string) => new Date(d);
  const base = { stage: "needs_info" as const, info_requested_at: asked, handed_off_at: null };
  assert.equal(sweepAction({ ...base, chase_count: 0 }, [2, 5], at("2026-12-02T07:00:00Z")), null);
  assert.deepEqual(sweepAction({ ...base, chase_count: 0 }, [2, 5], at("2026-12-03T10:00:00Z")), { kind: "chase", n: 1 });
  assert.equal(sweepAction({ ...base, chase_count: 1 }, [2, 5], at("2026-12-05T10:00:00Z")), null);
  assert.deepEqual(sweepAction({ ...base, chase_count: 1 }, [2, 5], at("2026-12-06T10:00:00Z")), { kind: "chase", n: 2 });
  assert.equal(sweepAction({ ...base, chase_count: 2 }, [2, 5], at("2026-12-06T10:00:00Z")), null);
  assert.deepEqual(sweepAction({ ...base, chase_count: 2 }, [2, 5], at("2026-12-07T10:00:00Z")), { kind: "handoff" });
  assert.equal(sweepAction({ ...base, chase_count: 2, handed_off_at: asked }, [2, 5], at("2026-12-09T10:00:00Z")), null);
  assert.equal(sweepAction({ ...base, stage: "ready_to_quote", chase_count: 0 }, [2, 5], at("2026-12-09T10:00:00Z")), null);
});

test("owner alert and helpers", () => {
  const a = ownerAlert({ name: "Hampton by Hilton", channel: "email", brochureLabel: "Hotels", missing: ["photos"], summary: "6 shower trays, anti-slip" });
  assert.equal(a.title, "New lead: Hampton by Hilton (Hotels)");
  assert.match(a.body, /Needs photos/);
  assert.deepEqual(parseFrom('"Jane Smith" <Jane@Hotel.co.uk>'), { name: "Jane Smith", email: "jane@hotel.co.uk" });
  assert.deepEqual(parseFrom("ops@care.org"), { name: null, email: "ops@care.org" });
  assert.equal(freshReply("Photos attached, it's BL1 4QR\n\nOn Mon, 1 Dec 2026 at 09:00, Paul wrote:\n> Hi"), "Photos attached, it's BL1 4QR");
  assert.match(appendMessage("first", "second", "Reply"), /first\n\n\[Reply\] second/);
});

import { cleanQuotePick, followUpAction, quoteTotals, reasonFromReply, ruleQuote } from "./lead-flow-pure";

const ITEMS = [
  { id: "a", label: "Anti-slip treatment, shower tray", unit: "each", price_pence: 6500, keywords: ["shower tray", "tray"], always: false },
  { id: "b", label: "Anti-slip treatment, bath", unit: "each", price_pence: 7500, keywords: ["bath"], always: false },
  { id: "c", label: "Floor anti-slip", unit: "m²", price_pence: 1800, keywords: ["floor"], always: false },
  { id: "v", label: "Call-out and set-up", unit: "visit", price_pence: 4500, keywords: [], always: true },
];

test("follow-ups: day 1, 3, 7, 21, then lost on day 30", () => {
  const q = "2026-12-01T09:00:00Z";
  const base = { stage: "quoted" as const, quoted_at: q };
  assert.equal(followUpAction({ ...base, followup_count: 0 }, new Date("2026-12-01T20:00:00Z")), null);
  assert.deepEqual(followUpAction({ ...base, followup_count: 0 }, new Date("2026-12-02T10:00:00Z")), { kind: "followup", n: 1, day: 1 });
  assert.deepEqual(followUpAction({ ...base, followup_count: 3 }, new Date("2026-12-22T10:00:00Z")), { kind: "followup", n: 4, day: 21 });
  assert.equal(followUpAction({ ...base, followup_count: 4 }, new Date("2026-12-29T10:00:00Z")), null);
  assert.deepEqual(followUpAction({ ...base, followup_count: 4 }, new Date("2026-12-31T10:00:00Z")), { kind: "lost" });
  assert.equal(followUpAction({ ...base, stage: "won", followup_count: 0 }, new Date("2026-12-31T10:00:00Z")), null);
});

test("quotes: rules read quantities, Claude's pick is checked against the list", () => {
  const r = ruleQuote("We have 6 shower trays and 20m2 of floor", ITEMS);
  assert.deepEqual(r.map((l) => [l.description, l.quantity]), [["Anti-slip treatment, shower tray", 6], ["Floor anti-slip", 20], ["Call-out and set-up", 1]]);
  const c = cleanQuotePick({ lines: [{ id: "b", quantity: 4 }, { id: "zzz", quantity: 2 }, { id: "b", quantity: 9 }, { id: "a", quantity: -1 }] }, ITEMS);
  assert.deepEqual(c?.map((l) => [l.description, l.quantity, l.unitPence]), [["Anti-slip treatment, bath", 4, 7500], ["Call-out and set-up", 1, 4500]]);
  assert.equal(cleanQuotePick({ nope: 1 }, ITEMS), null);
  assert.deepEqual(quoteTotals([{ description: "x", quantity: 2, unitPence: 6500 }], 20), { subtotal: 13000, total: 15600 });
});

test("lost reasons from a reply", () => {
  assert.equal(reasonFromReply("Too expensive sorry"), "Price");
  assert.equal(reasonFromReply("we went with someone else"), "Went with someone else");
  assert.equal(reasonFromReply("maybe next year"), "Timing");
  assert.equal(reasonFromReply("thanks"), null);
});
