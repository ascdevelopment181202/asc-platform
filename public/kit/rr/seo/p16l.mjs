// p16: replace llms.txt with the managed copy in the ASC platform repo (public/kit/rr/seo/llms.txt),
// keeping any page lines p13 added that the managed copy does not list yet. Never fails the build:
// if the managed copy can't be fetched or looks wrong, the built llms.txt is left as it is.
import fs from 'fs';
const SRC = 'https://app.ascdev.tech/kit/rr/seo/llms.txt';
const lp = 'public/llms.txt';
let r;
try { r = await fetch(SRC, { cache: 'no-store' }); } catch (e) { console.log('p16: fetch failed, llms.txt unchanged'); process.exit(0); }
if (!r.ok) { console.log(`p16: fetch ${r.status}, llms.txt unchanged`); process.exit(0); }
let n = (await r.text()).replace(/\r\n/g, '\n');
if (!n.startsWith('# Refresh Revive Exterior Cleaning') || n.length < 1500 || !n.includes('07549 064190')) { console.log('p16: managed copy looks wrong, llms.txt unchanged'); process.exit(0); }
const old = fs.existsSync(lp) ? fs.readFileSync(lp, 'utf8') : '';
let kept = 0;
for (const l of old.split('\n')) {
  const m = l.match(/^- .+: (https:\/\/www\.refreshrevivecleaning\.co\.uk\/[a-z0-9-]+\/)$/);
  if (!m || n.includes(m[1])) continue;
  n = n.includes('## Areas covered') ? n.replace('## Areas covered', `${l}\n\n## Areas covered`) : n + `\n${l}\n`;
  kept++;
}
if (!n.endsWith('\n')) n += '\n';
fs.writeFileSync(lp, n);
console.log(`p16: llms.txt replaced from the platform copy (${n.length} chars, ${kept} page lines kept)`);
