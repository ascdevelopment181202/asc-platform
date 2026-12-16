// p13: applies site.json (SEO fixes and new pages) to the built site in public/. Additive and idempotent.
// Fails the build (keeping the last good deploy live) if anything structural is wrong.
import fs from 'fs';
import path from 'path';

const PUB = 'public', BASE = 'https://www.refreshrevivecleaning.co.uk';
const site = JSON.parse(fs.readFileSync('site.json', 'utf8'));
const log = [];
const file = (p) => path.join(PUB, p === '/' ? 'index.html' : p.replace(/^\/|\/$/g, '') + '/index.html');
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/'/g, '&#39;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const read = (p) => fs.readFileSync(file(p), 'utf8');

function setMeta(h, title, description) {
  if (title) {
    if (!/<title>[^<]*<\/title>/.test(h)) throw new Error('no <title>');
    h = h.replace(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`);
    h = h.replace(/(<meta property=["']og:title["'] content=)(["'])[^"']*\2/, `$1'${esc(title)}'`);
  }
  if (description) {
    if (!/<meta name=["']description["'] content=(["'])[^"']*\1/.test(h)) throw new Error('no meta description');
    h = h.replace(/(<meta name=["']description["'] content=)(["'])[^"']*\2/, `$1'${esc(description)}'`);
    h = h.replace(/(<meta property=["']og:description["'] content=)(["'])[^"']*\2/, `$1'${esc(description)}'`);
  }
  return h;
}
function ensureCanonical(h, p) {
  if (/<link rel=["']canonical["']/.test(h)) return h;
  log.push(`canonical added ${p}`);
  return h.replace(/(<meta name=["']description["'][^>]*>)/, `$1<link rel='canonical' href='${BASE}${p}'>`);
}

// 1. Meta fixes on existing pages
for (const [p, m] of Object.entries(site.meta || {})) {
  if (!fs.existsSync(file(p))) { log.push(`meta skip, no page ${p}`); continue; }
  if (m.title && m.title.length > 60) throw new Error(`title over 60: ${p}`);
  if (m.description && m.description.length > 160) throw new Error(`description over 160: ${p}`);
  fs.writeFileSync(file(p), setMeta(read(p), m.title, m.description));
  log.push(`meta ${p}`);
}

// 2. New pages, built from the roof cleaning page so they match the site
const tpl = read('/roof-cleaning-bolton/');
const headEnd = tpl.indexOf('</head>'), mainStart = tpl.indexOf("<main class='wrap'>"), ctaStart = tpl.indexOf("<div class='cta'>", mainStart), mainEnd = tpl.indexOf('</main>');
if (headEnd < 0 || mainStart < 0 || ctaStart < 0 || mainEnd < 0) throw new Error('template structure changed');
const tail = tpl.slice(ctaStart, mainEnd); // CTA, services and areas grids
for (const pg of site.pages || []) {
  if (!/^\/[a-z0-9-]+\/$/.test(pg.path)) throw new Error(`bad path ${pg.path}`);
  if (pg.title.length > 60 || pg.description.length > 160) throw new Error(`meta too long ${pg.path}`);
  let head = tpl.slice(0, headEnd).replace(/<script type='application\/ld\+json'>[\s\S]*?<\/script>/, `<script type='application/ld+json'>${JSON.stringify(pg.schema)}</script>`);
  head = setMeta(head, pg.title, pg.description)
    .replace(/(<link rel=["']canonical["'] href=)(["'])[^"']*\2/, `$1'${BASE}${pg.path}'`)
    .replace(/(<meta property=["']og:url["'] content=)(["'])[^"']*\2/, `$1'${BASE}${pg.path}'`);
  const crumbs = `<nav class='crumbs' aria-label='Breadcrumb'>${pg.crumbs.map(([n, href]) => (href ? `<a href='${href}'>${esc(n)}</a>` : esc(n))).join(' / ')}</nav>`;
  const faq = (pg.faq || []).length ? `<h2>${esc(pg.faqTitle || 'Questions')}</h2>` + pg.faq.map((f) => `<details><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join('') : '';
  const trust = `<ul class='trust'>${(pg.trust || []).map((t) => `<li>${esc(t)}</li>`).join('')}</ul>`;
  const main = `<main class='wrap'>${crumbs}\n<h1>${esc(pg.h1)}</h1><p class='lead'>${esc(pg.lead)}</p>${pg.price ? `<div class='price'>${esc(pg.price)}</div>` : ''}${trust}\n${pg.html}\n${faq}\n${tail}</main>`;
  const out = head + '</head><body>\n' + tpl.slice(tpl.indexOf('<header>'), mainStart) + main + tpl.slice(mainEnd + 7);
  if (/noindex/.test(out)) throw new Error(`noindex in ${pg.path}`);
  fs.mkdirSync(path.dirname(file(pg.path)), { recursive: true });
  fs.writeFileSync(file(pg.path), out);
  // sitemap
  const sm = path.join(PUB, 'sitemap.xml');
  let x = fs.readFileSync(sm, 'utf8');
  if (!x.includes(`<loc>${BASE}${pg.path}</loc>`)) {
    x = x.replace('</urlset>', `<url><loc>${BASE}${pg.path}</loc><lastmod>${pg.updated || new Date().toISOString().slice(0, 10)}</lastmod><changefreq>monthly</changefreq><priority>0.8</priority></url>\n</urlset>`);
    fs.writeFileSync(sm, x);
  }
  // llms.txt
  if (pg.llms) {
    const lp = path.join(PUB, 'llms.txt');
    let l = fs.readFileSync(lp, 'utf8');
    if (!l.includes(`${BASE}${pg.path}`)) {
      l = l.includes('## Areas covered') ? l.replace('## Areas covered', `- ${pg.llms}: ${BASE}${pg.path}\n\n## Areas covered`) : l + `\n- ${pg.llms}: ${BASE}${pg.path}\n`;
      fs.writeFileSync(lp, l);
    }
  }
  log.push(`page ${pg.path}`);
}

// 3. Internal links and small text edits (exact text, once; skipped and logged if the text isn't there)
for (const e of site.edits || []) {
  if (!fs.existsSync(file(e.path))) { log.push(`edit skip, no page ${e.path}`); continue; }
  let h = read(e.path);
  if (e.replace && h.includes(e.replace)) { log.push(`edit already done ${e.path}`); continue; }
  if (!h.includes(e.find)) { log.push(`edit text not found ${e.path}: ${e.find.slice(0, 50)}`); continue; }
  fs.writeFileSync(file(e.path), h.replace(e.find, e.replace));
  log.push(`edit ${e.path}`);
}

// 4. Every page has a canonical
(function walk(d) {
  for (const x of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, x.name);
    if (x.isDirectory()) { if (x.name !== 'm') walk(p); continue; }
    if (x.name !== 'index.html') continue;
    const rel = '/' + path.relative(PUB, path.dirname(p)).replace(/\\/g, '/');
    const url = rel === '/' ? '/' : rel + '/';
    const h = fs.readFileSync(p, 'utf8');
    const h2 = ensureCanonical(h, url);
    if (h2 !== h) fs.writeFileSync(p, h2);
  }
})(PUB);

// 5. Sitemap lastmod: the real date each page last changed (site.json "lastmod" map and page "updated").
// Only ever moves a date forward; a page without a known date keeps what it has.
{
  const sm = path.join(PUB, 'sitemap.xml');
  let x = fs.readFileSync(sm, 'utf8');
  const dates = { ...(site.lastmod || {}) };
  for (const pg of site.pages || []) if (pg.updated) dates[pg.path] = pg.updated;
  let n = 0;
  for (const [p, d] of Object.entries(dates)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new Error(`bad lastmod ${p}`);
    const re = new RegExp(`(<loc>${BASE.replace(/[.]/g, '\\.')}${p.replace(/[.]/g, '\\.')}</loc>)(<lastmod>([^<]*)</lastmod>)?`);
    const m = x.match(re);
    if (!m) continue;
    if (m[3] && m[3] >= d) continue;
    x = x.replace(re, `$1<lastmod>${d}</lastmod>`);
    n++;
  }
  if (!x.includes('</urlset>')) throw new Error('sitemap broken');
  fs.writeFileSync(sm, x);
  log.push(`lastmod ${n} updated`);
}

// 6. IndexNow key file, so Bing (and ChatGPT search, which uses Bing) can be told about changed pages.
if (site.indexnow) {
  if (!/^[a-f0-9]{32}$/.test(site.indexnow)) throw new Error('bad indexnow key');
  fs.writeFileSync(path.join(PUB, `${site.indexnow}.txt`), site.indexnow);
  log.push('indexnow key');
}

console.log('p13 applied: ' + log.join('; '));
