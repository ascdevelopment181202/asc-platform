// p14: applies the copy changes the client published from their CRM (Website tab).
// Reads them from the ASC platform. If the platform can't be reached the build fails, so the last good site stays live.
import fs from 'fs';
import path from 'path';

const URL_ = 'https://app.ascdev.tech/api/site-copy/' + process.env.SITE_COPY_KEY;
const PUB = 'public';
const file = (p) => path.join(PUB, p === '/' ? 'index.html' : p.replace(/^\/|\/$/g, '') + '/index.html');
const ENT = { '&amp;': '&', '&#39;': "'", '&apos;': "'", '&quot;': '"', '&lt;': '<', '&gt;': '>', '&nbsp;': ' ', '&pound;': '£', '&middot;': '·' };
const decode = (s) => s.replace(/&(amp|#39|apos|quot|lt|gt|nbsp|pound|middot);/g, (m) => ENT[m] ?? m).replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const js = (s) => JSON.stringify(decode(s)).slice(1, -1);

if (!process.env.SITE_COPY_KEY) { console.log('p14: no SITE_COPY_KEY, skipped'); process.exit(0); }
const r = await fetch(URL_, { cache: 'no-store' });
if (!r.ok) throw new Error(`p14: copy edits fetch failed ${r.status}`);
const { edits } = await r.json();
if (!Array.isArray(edits)) throw new Error('p14: bad response');
const byPath = {};
for (const e of edits) (byPath[e.path] ||= []).push(e);
let ok = 0, miss = 0;
for (const [p, list] of Object.entries(byPath)) {
  const f = file(p);
  if (!fs.existsSync(f)) { console.log(`p14: no page ${p}`); miss += list.length; continue; }
  let h = fs.readFileSync(f, 'utf8');
  for (const e of list) {
    const before = h;
    if (e.kind === 'title') {
      h = h.replace(`<title>${e.find}</title>`, () => `<title>${e.replace}</title>`);
      h = h.replace(new RegExp(`(<meta property=["']og:title["'] content=)(["'])${esc(e.find)}\\2`), (_, a, q) => `${a}${q}${e.replace}${q}`);
    } else if (e.kind === 'description') {
      h = h.replace(new RegExp(`(<meta (?:name|property)=["'](?:og:)?description["'] content=)(["'])${esc(e.find)}\\2`, 'g'), (_, a, q) => `${a}${q}${e.replace}${q}`);
    } else {
      h = h.split(`>${e.find}</`).join(`>${e.replace}</`);
    }
    if (h === before) { miss++; console.log(`p14: not found on ${p}: ${decode(e.find).slice(0, 60)}`); continue; }
    // Keep structured data (FAQ answers, service descriptions) in step with the visible text.
    h = h.split(`"${js(e.find)}"`).join(`"${js(e.replace)}"`);
    ok++;
  }
  fs.writeFileSync(f, h);
}
console.log(`p14: ${ok} copy changes applied, ${miss} not found`);
