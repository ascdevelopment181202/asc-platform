import { test } from "node:test";
import assert from "node:assert/strict";
import { commonPrimary, gained, missingCategories, profileHealth, type ProfileData } from "./health";

const rival = (o: Partial<ProfileData>): ProfileData => ({ name: "R", category: "Paving contractor", additionalCategories: ["Driveway contractor"], reviews: 80, photos: 60, rating: 4.8, ...o });

test("a complete profile that keeps up scores high", () => {
  const me: ProfileData = { name: "Me", category: "Paving contractor", additionalCategories: ["Driveway contractor", "Landscaper"], description: "x".repeat(650), photos: 70, reviews: 90, rating: 4.9, hasHours: true, website: "https://me.co.uk", phone: "0114", claimed: true };
  const h = profileHealth(me, [rival({}), rival({}), rival({})]);
  assert.ok(h.score >= 95, `score ${h.score}`);
  assert.ok(h.checks.every((c) => !c.fix));
});

test("a thin profile scores low and every gap has a fix", () => {
  const me: ProfileData = { name: "Me", category: "Contractor", reviews: 6, photos: 3, rating: 4.1 };
  const h = profileHealth(me, [rival({}), rival({}), rival({})]);
  assert.ok(h.score < 40, `score ${h.score}`);
  const primary = h.checks.find((c) => c.key === "primary_category")!;
  assert.match(primary.fix!, /Paving contractor/);
  assert.ok(h.checks.filter((c) => c.score < 1).every((c) => c.fix));
  // weakest first
  assert.ok(h.checks[0].score <= h.checks[h.checks.length - 1].score);
});

test("review velocity only counts when there's history", () => {
  const me: ProfileData = { name: "Me", reviews: 50 };
  assert.ok(!profileHealth(me, []).checks.some((c) => c.key === "review_velocity"));
  const h = profileHealth(me, [], { reviewsGained: 1, competitorReviewsGained: [6, 8] });
  assert.equal(h.checks.find((c) => c.key === "review_velocity")!.score, 1 / 7);
});

test("missingCategories and commonPrimary need two competitors to agree", () => {
  const comps = [rival({ additionalCategories: ["Driveway contractor", "Patio builder"] }), rival({ additionalCategories: ["Patio builder"] }), rival({ category: "Landscaper", additionalCategories: [] })];
  assert.deepEqual(missingCategories({ name: "Me", category: "Paving contractor" }, comps), ["Patio builder"]);
  assert.equal(commonPrimary(comps), "Paving contractor");
  assert.equal(commonPrimary([rival({}), rival({ category: "Landscaper" })]), null);
});

test("gained never goes negative", () => {
  assert.equal(gained(10, 12), 0);
  assert.equal(gained(15, 12), 3);
  assert.equal(gained(15, null), null);
});
