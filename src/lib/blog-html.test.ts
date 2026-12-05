import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanBody, dueNow, renderIndex, renderPost, renderSitemap, slugify, type BlogSite } from "./blog-html";

const site: BlogSite = { business: "Refresh Revive", siteUrl: "https://example.co.uk", token: "f38cd05724d94a40", appUrl: "https://app.ascdev.tech", phone: "07549 064190", ink: "#0f0f0e", accent: "#e3ab2b", paper: "#fbf9f5", font: "Archivo" };
const post = { slug: "roof-moss-bolton", title: "When to remove roof moss in Bolton", description: "A guide.", body_html: "<p>Hello</p>", published_at: "2026-12-07T07:00:00Z" };

test("slugify makes clean slugs", () => {
  assert.equal(slugify("When should you clean your roof? A Bolton guide"), "when-should-you-clean-your-roof-a-bolton-guide");
  assert.equal(slugify("Gutters & soffits: what it costs"), "gutters-and-soffits-what-it-costs");
  assert.ok(slugify("x".repeat(200)).length <= 70);
});

test("cleanBody keeps article tags and own links only", () => {
  const out = cleanBody(`<h1>T</h1><p style="x">Hi <a href="https://evil.com">there</a> <a href="/#contact">quote</a></p><script>alert(1)</script><img src=x>`, site.siteUrl);
  assert.equal(out, `T<p>Hi there <a href="/#contact">quote</a></p>`);
  assert.equal(cleanBody("<p>a — b</p>", site.siteUrl), "<p>a, b</p>");
});

test("pages carry canonical, schema and no em dashes", () => {
  const p = renderPost(site, post, [post]);
  assert.match(p, /<link rel="canonical" href="https:\/\/example.co.uk\/blog\/roof-moss-bolton">/);
  assert.match(p, /"BlogPosting"/);
  assert.ok(!p.includes("—"));
  assert.match(renderIndex(site, [post]), /href="\/blog\/roof-moss-bolton"/);
  assert.match(renderSitemap(site, [post]), /<loc>https:\/\/example.co.uk\/blog\/roof-moss-bolton<\/loc>/);
});

test("schedule defaults to Monday and Thursday from 7am", () => {
  assert.equal(dueNow({ weekday: 1, hm: "07:05" }), true);
  assert.equal(dueNow({ weekday: 1, hm: "06:59" }), false);
  assert.equal(dueNow({ weekday: 2, hm: "09:00" }), false);
  assert.equal(dueNow({ weekday: 4, hm: "12:00" }), true);
  assert.equal(dueNow({ weekday: 3, hm: "10:00" }, [3], 9), true);
});
