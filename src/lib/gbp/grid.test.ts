import { test } from "node:test";
import assert from "node:assert/strict";
import { band, coverageChange, gridPoints, isClientListing, summariseGrid, tallyCompetitors, zoomFor, type PointResult } from "./grid";

test("gridPoints makes a square centred on the business, north first", () => {
  const pts = gridPoints({ lat: 53.38, lng: -1.47 }, 5, 8);
  assert.equal(pts.length, 25);
  const mid = pts.find((p) => p.row === 2 && p.col === 2)!;
  assert.equal(mid.lat, 53.38);
  assert.equal(mid.lng, -1.47);
  const nw = pts[0];
  assert.ok(nw.lat > mid.lat && nw.lng < mid.lng);
  // edge is about 8 km north of the centre
  assert.ok(Math.abs((nw.lat - mid.lat) * 110.574 - 8) < 0.01);
});

test("gridPoints of size 1 is just the centre", () => {
  assert.deepEqual(gridPoints({ lat: 1, lng: 2 }, 1, 5), [{ row: 0, col: 0, lat: 1, lng: 2 }]);
});

test("zoomFor gets closer as points get closer", () => {
  assert.ok(zoomFor(1, 5) > zoomFor(20, 5));
});

test("isClientListing matches by id, then domain, then name", () => {
  assert.equal(isClientListing({ name: "Other", cid: "1" }, { cid: "1" }), true);
  assert.equal(isClientListing({ name: "P I C Driveways", cid: "2" }, { cid: "1", name: "P I C Driveways" }), false);
  assert.equal(isClientListing({ name: "X", domain: "www.picdriveways.co.uk" }, { domain: "picdriveways.co.uk" }), true);
  assert.equal(isClientListing({ name: "P.I.C Driveways Ltd" }, { name: "PIC Driveways" }), true);
  assert.equal(isClientListing({ name: "Abc" }, { name: "Abc" }), false); // too short to trust
});

test("summariseGrid: coverage is top 3, found is top 20, average only where found", () => {
  const s = summariseGrid([{ rank: 1 }, { rank: 3 }, { rank: 7 }, { rank: null }]);
  assert.equal(s.coverage, 0.5);
  assert.equal(s.found, 0.75);
  assert.equal(s.avgRank, 3.7);
  assert.deepEqual(summariseGrid([]), { coverage: 0, found: 0, avgRank: null, points: 0 });
});

test("band", () => {
  assert.equal(band(2), "top3");
  assert.equal(band(8), "good");
  assert.equal(band(15), "weak");
  assert.equal(band(null), "none");
  assert.equal(band(25), "none");
});

test("tallyCompetitors ranks rivals by top-3 appearances and skips the client", () => {
  const p = (top: string[]): PointResult => ({ row: 0, col: 0, lat: 0, lng: 0, rank: null, top: top.map((n) => ({ name: n, cid: n })) });
  const t = tallyCompetitors([p(["A", "Client Co", "B"]), p(["A", "B", "C"]), p(["C", "A", "D"])], { cid: "Client Co" });
  assert.equal(t[0].name, "A");
  assert.equal(t[0].top3, 3);
  assert.ok(!t.some((x) => x.name === "Client Co"));
});

test("coverageChange in percentage points", () => {
  assert.equal(coverageChange(0.6, 0.4), 20);
  assert.equal(coverageChange(0.6, null), null);
});
