// Pure: renders blog pages for client sites. No I/O, so it can be tested.

export type BlogPost = { slug: string; title: string; description: string; body_html: string; published_at: string };

export type BlogSite = {
  business: string;
  brand?: string; // short name for the end of page titles; the business name when empty
  siteUrl: string; // canonical origin of the client's site
  token: string; // tracking token, for visit counts
  appUrl: string;
  phone?: string;
  quoteUrl?: string;
  bookingUrl?: string;
  area?: string; // "Bolton and the North West"
  logo?: string;
  ink: string;
  accent: string;
  paper: string;
  font: string;
  fontUrl?: string;
};

export const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
const noDash = (s: string) => s.replace(/\s*[\u2014\u2013]\s*/g, ", ");

/** A post title turned into a URL slug: lowercase words joined by hyphens, at most 70 characters. */
export function slugify(title: string): string {
  return title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 70)
    .replace(/-+[^-]*$/, (m) => (m.length > 20 ? "" : m))
    .replace(/-+$/g, "");
}

const ALLOWED = new Set(["p", "h2", "h3", "ul", "ol", "li", "strong", "em", "a", "blockquote", "br"]);

/** Keeps only simple article tags, and links only to the client's own site or a phone number. Everything else is dropped as text. */
export function cleanBody(html: string, siteUrl: string): string {
  const own = siteUrl.replace(/\/$/, "");
  let out = noDash(html).replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, "");
  out = out.replace(/<\/?([a-zA-Z0-9]+)([^>]*)>/g, (tag, name: string, attrs: string) => {
    const n = name.toLowerCase();
    if (!ALLOWED.has(n)) return "";
    if (tag.startsWith("</")) return `</${n}>`;
    if (n !== "a") return n === "br" ? "<br>" : `<${n}>`;
    const href = /href\s*=\s*["']([^"']+)["']/i.exec(attrs)?.[1] ?? "";
    const ok = href.startsWith("/") || href.startsWith("tel:") || href.startsWith("#") || (own && href.startsWith(own));
    return ok ? `<a href="${esc(href)}">` : "<a>";
  });
  return out.replace(/<a>([\s\S]*?)<\/a>/g, "$1").trim();
}

const dateLabel = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/London" });
const readMins = (html: string) => Math.max(2, Math.round(html.replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length / 220));

function shell(site: BlogSite, o: { title: string; description: string; canonical: string; schema: unknown[]; body: string }) {
  const fontLink = site.fontUrl ? `<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="${esc(site.fontUrl)}">` : "";
  const cta = [site.quoteUrl && `<a class="btn" href="${esc(site.quoteUrl)}">Get a free quote</a>`, site.bookingUrl && `<a class="btn ln" href="${esc(site.bookingUrl)}">Book a visit</a>`, site.phone && `<a class="btn ln" href="tel:${esc(site.phone.replace(/[^+\d]/g, ""))}">Call ${esc(site.phone)}</a>`].filter(Boolean).join("");
  const beacon = `<script>(function(){try{var b=JSON.stringify({t:'${site.token}',k:'view',p:location.pathname,r:document.referrer||'',q:location.search||''});navigator.sendBeacon?navigator.sendBeacon('${site.appUrl}/api/seo/t',new Blob([b],{type:'text/plain'})):fetch('${site.appUrl}/api/seo/t',{method:'POST',body:b,keepalive:true,mode:'cors'});document.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('a[href^="tel:"]');if(a){var c=JSON.stringify({t:'${site.token}',k:'call',p:location.pathname,r:'',q:''});navigator.sendBeacon&&navigator.sendBeacon('${site.appUrl}/api/seo/t',new Blob([c],{type:'text/plain'}))}})}catch(e){}})()</script>`;
  return `<!DOCTYPE html>
<html lang="en-GB"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(o.title)}</title>
<meta name="description" content="${esc(o.description)}">
<link rel="canonical" href="${esc(o.canonical)}">
<meta property="og:type" content="article"><meta property="og:title" content="${esc(o.title)}"><meta property="og:description" content="${esc(o.description)}"><meta property="og:url" content="${esc(o.canonical)}"><meta property="og:locale" content="en_GB"><meta property="og:site_name" content="${esc(site.business)}">
${site.logo ? `<link rel="icon" href="${esc(site.logo)}">` : ""}
${fontLink}
<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@graph": o.schema }).replace(/</g, "\\u003c")}</script>
<style>
:root{--ink:${site.ink};--accent:${site.accent};--paper:${site.paper};--txt:#3d3a35;--line:rgba(15,15,14,.12);--f:${site.font},system-ui,-apple-system,sans-serif}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}body{margin:0;background:var(--paper);color:var(--ink);font:17px/1.7 var(--f)}
a{color:inherit}img{max-width:100%}
.top{background:var(--ink);color:#fff}.top .w{display:flex;align-items:center;justify-content:space-between;gap:16px;min-height:68px}
.logo{display:flex;align-items:center;gap:10px;text-decoration:none;font-weight:800;letter-spacing:-.01em}.logo img{height:40px;width:auto}
.top nav{display:flex;gap:18px;font-size:15px;font-weight:600}.top nav a{text-decoration:none;opacity:.85}.top nav a:hover{opacity:1}
.w{max-width:1080px;margin:0 auto;padding:0 22px}.n{max-width:720px;margin:0 auto;padding:0 22px}
.hd{padding:56px 0 28px;border-bottom:1px solid var(--line)}
.eb{font-size:12px;font-weight:700;letter-spacing:.16em;text-transform:uppercase;color:var(--txt)}
h1{font-size:clamp(32px,5vw,50px);line-height:1.08;letter-spacing:-.02em;margin:12px 0 14px;font-weight:800}
.meta{font-size:14px;color:var(--txt)}
article{padding:34px 0 10px}article h2{font-size:clamp(22px,3vw,28px);line-height:1.25;margin:38px 0 10px;letter-spacing:-.01em}article h3{font-size:20px;margin:28px 0 6px}
article p,article li{color:#2b2925}article ul,article ol{padding-left:22px}article li{margin:6px 0}article a{text-decoration-color:var(--accent);text-decoration-thickness:2px;text-underline-offset:3px;font-weight:600}
article blockquote{margin:24px 0;padding:4px 0 4px 18px;border-left:4px solid var(--accent);font-size:19px}
.cta{margin:40px 0 56px;padding:28px;border-radius:18px;background:var(--ink);color:#fff}.cta h2{margin:0 0 6px;font-size:24px}.cta p{margin:0 0 18px;color:rgba(255,255,255,.8)}
.btns{display:flex;flex-wrap:wrap;gap:10px}.btn{display:inline-flex;align-items:center;min-height:48px;padding:0 20px;border-radius:999px;background:var(--accent);color:var(--ink);font-weight:700;text-decoration:none;font-size:15px}.btn.ln{background:transparent;color:inherit;box-shadow:inset 0 0 0 1.5px currentColor}
.list{list-style:none;padding:0;margin:26px 0 60px;display:grid;gap:14px}.list a{display:block;padding:22px;border:1px solid var(--line);border-radius:16px;background:#fff;text-decoration:none}.list a:hover{border-color:var(--ink)}
.list b{display:block;font-size:21px;line-height:1.3;letter-spacing:-.01em}.list span{display:block;margin-top:6px;color:var(--txt);font-size:15.5px}.list small{display:block;margin-top:10px;font-size:13px;color:var(--txt)}
.back{display:inline-block;margin-top:6px;font-size:14px;font-weight:600}
footer{border-top:1px solid var(--line);padding:26px 0 40px;font-size:14px;color:var(--txt)}
@media(max-width:640px){.top nav a:not(.k){display:none}.hd{padding:38px 0 20px}.cta{padding:22px}}
</style>
</head><body>
<header class="top"><div class="w"><a class="logo" href="/">${site.logo ? `<img src="${esc(site.logo)}" alt="" width="58" height="40">` : ""}<span>${esc(site.business)}</span></a>
<nav aria-label="Main"><a href="/">Home</a><a href="/blog">Blog</a><a href="/#contact">Contact</a>${site.phone ? `<a class="k" href="tel:${esc(site.phone.replace(/[^+\d]/g, ""))}">${esc(site.phone)}</a>` : ""}</nav></div></header>
<main>${o.body.replace("{{CTA}}", cta)}</main>
<footer><div class="w">© ${new Date().getFullYear()} ${esc(site.business)}${site.area ? ` · ${esc(site.area)}` : ""}</div></footer>
${beacon}
</body></html>`;
}

const org = (site: BlogSite) => ({ "@type": "Organization", "@id": `${site.siteUrl}/#business`, name: site.business, url: `${site.siteUrl}/`, ...(site.logo ? { logo: `${site.siteUrl}${site.logo.startsWith("/") ? site.logo : `/${site.logo}`}` } : {}) });

export function renderIndex(site: BlogSite, posts: BlogPost[]): string {
  const canonical = `${site.siteUrl}/blog`;
  const title = `Blog | ${site.brand || site.business}`;
  const description = `Advice, guides and recent jobs from ${site.business}${site.area ? `, ${site.area}` : ""}.`;
  const items = posts.length
    ? posts.map((p) => `<li><a href="/blog/${esc(p.slug)}"><b>${esc(p.title)}</b><span>${esc(p.description)}</span><small>${dateLabel(p.published_at)} · ${readMins(p.body_html)} min read</small></a></li>`).join("")
    : `<li><p>The first posts are on their way.</p></li>`;
  return shell(site, {
    title,
    description,
    canonical,
    schema: [org(site), { "@type": "Blog", "@id": `${canonical}#blog`, url: canonical, name: title, publisher: { "@id": `${site.siteUrl}/#business` }, blogPost: posts.slice(0, 20).map((p) => ({ "@type": "BlogPosting", headline: p.title, url: `${site.siteUrl}/blog/${p.slug}`, datePublished: p.published_at })) }, { "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: "Home", item: `${site.siteUrl}/` }, { "@type": "ListItem", position: 2, name: "Blog", item: canonical }] }],
    body: `<section class="hd"><div class="n"><span class="eb">Blog</span><h1>Advice and recent work</h1><p class="meta">${esc(description)}</p></div></section><div class="n"><ul class="list">${items}</ul><div class="cta"><h2>Want a price for your job?</h2><p>Free, no-obligation quote.</p><div class="btns">{{CTA}}</div></div></div>`,
  });
}

export function renderPost(site: BlogSite, post: BlogPost, more: BlogPost[]): string {
  const canonical = `${site.siteUrl}/blog/${post.slug}`;
  const others = more.filter((m) => m.slug !== post.slug).slice(0, 3);
  return shell(site, {
    title: `${post.title} | ${site.brand || site.business}`,
    description: post.description,
    canonical,
    schema: [
      org(site),
      { "@type": "BlogPosting", "@id": `${canonical}#post`, headline: post.title, description: post.description, datePublished: post.published_at, dateModified: post.published_at, mainEntityOfPage: canonical, url: canonical, inLanguage: "en-GB", author: { "@id": `${site.siteUrl}/#business` }, publisher: { "@id": `${site.siteUrl}/#business` } },
      { "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: "Home", item: `${site.siteUrl}/` }, { "@type": "ListItem", position: 2, name: "Blog", item: `${site.siteUrl}/blog` }, { "@type": "ListItem", position: 3, name: post.title, item: canonical }] },
    ],
    body: `<section class="hd"><div class="n"><a class="back" href="/blog">Back to the blog</a><h1>${esc(post.title)}</h1><p class="meta">${dateLabel(post.published_at)} · ${readMins(post.body_html)} min read · ${esc(site.business)}</p></div></section>
<div class="n"><article>${post.body_html}</article>
<div class="cta"><h2>Need this done properly?</h2><p>Free, no-obligation quote${site.area ? ` across ${esc(site.area)}` : ""}.</p><div class="btns">{{CTA}}</div></div>
${others.length ? `<h2 style="font-size:22px;margin:0">More from the blog</h2><ul class="list">${others.map((p) => `<li><a href="/blog/${esc(p.slug)}"><b>${esc(p.title)}</b><span>${esc(p.description)}</span></a></li>`).join("")}</ul>` : ""}</div>`,
  });
}

export function renderSitemap(site: BlogSite, posts: BlogPost[]): string {
  const urls = [`<url><loc>${site.siteUrl}/blog</loc>${posts[0] ? `<lastmod>${posts[0].published_at.slice(0, 10)}</lastmod>` : ""}</url>`, ...posts.map((p) => `<url><loc>${site.siteUrl}/blog/${esc(p.slug)}</loc><lastmod>${p.published_at.slice(0, 10)}</lastmod></url>`)];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join("")}</urlset>\n`;
}

/** Monday and Thursday at 7am unless the client's config says otherwise. */
export function dueNow(local: { weekday: number; hm: string }, days?: number[], hour?: number): boolean {
  const d = days?.length ? days : [1, 4];
  const h = String(hour ?? 7).padStart(2, "0");
  return d.includes(local.weekday) && local.hm >= `${h}:00`;
}
