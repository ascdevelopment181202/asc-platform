import { test } from "node:test";
import assert from "node:assert/strict";
import { applyEdits, checkValue, decode, encode, extractBlocks, pageName, sitemapPaths } from "./site-cms-pure";

const html = `<html><head><title>Roof Cleaning Bolton | Refresh Revive</title><meta name='description' content='Moss removal from &#163;450.'><meta property='og:description' content='Moss removal from &#163;450.'></head><body><header><p>Not editable</p></header><main class='wrap'><h1>Roof cleaning in Bolton</h1><p class='lead'>We clean roofs &amp; gutters.</p><p>Has a <a href='/x'>link</a> inside.</p><h2>Prices</h2><li>From £450</li><li>From £450</li><summary>Do you cover Horwich?</summary></main></body></html>`;

test("extractBlocks finds title, description and plain text inside main only", () => {
  const b = extractBlocks(html);
  assert.equal(b[0].kind, "title");
  assert.equal(b[1].kind, "description");
  assert.equal(b[1].text, "Moss removal from £450.");
  const texts = b.filter((x) => x.kind === "text").map((x) => x.text);
  assert.deepEqual(texts, ["Roof cleaning in Bolton", "We clean roofs & gutters.", "Prices", "From £450", "Do you cover Horwich?"]);
  assert.ok(!texts.includes("Not editable"));
  assert.equal(b.find((x) => x.text === "From £450")!.section, "Prices");
});

test("applyEdits replaces title, both descriptions and text, and reports misses", () => {
  const r = applyEdits(html, [
    { kind: "title", find: "Roof Cleaning Bolton | Refresh Revive", replace: "Roof Cleaning in Bolton | Refresh Revive" },
    { kind: "description", find: "Moss removal from &#163;450.", replace: encode("Roof moss removal from £450, insured.") },
    { kind: "text", find: "We clean roofs &amp; gutters.", replace: encode("We clean roofs, render & gutters.") },
    { kind: "text", find: "Not on this page", replace: "x" },
  ]);
  assert.equal(r.applied.length, 3);
  assert.equal(r.missed.length, 1);
  assert.match(r.html, /<title>Roof Cleaning in Bolton \| Refresh Revive<\/title>/);
  assert.equal((r.html.match(/Roof moss removal from £450, insured\./g) || []).length, 2);
  assert.match(r.html, />We clean roofs, render &amp; gutters\.</);
});

test("encode and decode round trip", () => {
  const s = `Paul's "best" <roofs> & gutters`;
  assert.equal(decode(encode(s)), s);
});

test("checkValue enforces Google limits", () => {
  assert.equal(checkValue("title", "a".repeat(50)), null);
  assert.match(checkValue("title", "a".repeat(80))!, /too long/);
  assert.match(checkValue("text", "   ")!, /empty/);
});

test("sitemapPaths skips blog and other hosts", () => {
  const xml = `<urlset><url><loc>https://www.x.co.uk/</loc></url><url><loc>https://www.x.co.uk/roof-cleaning-bolton/</loc></url><url><loc>https://www.x.co.uk/blog/a</loc></url></urlset>`;
  assert.deepEqual(sitemapPaths(xml, "https://www.x.co.uk"), ["/", "/roof-cleaning-bolton/"]);
  assert.equal(pageName("/roof-cleaning-bolton/"), "Roof cleaning bolton");
});
