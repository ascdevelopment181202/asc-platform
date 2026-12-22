// p17: Paul's changes of 22 Dec 2026. Homepage video under 3MB, unverified before/after pictures removed and replaced
// with real job photos, homepage services linked to their pages, gutter price from £120. Fails the build (last good
// deploy stays live) if anything it expects is missing. Assets live in asc-platform public/kit/rr/m/.
import fs from 'fs';
import crypto from 'crypto';
const SRC = 'https://app.ascdev.tech/kit/rr/m/';
const FILES = [
 [
  "hero-1080.mp4",
  "public/m/hero.mp4",
  "2306665ddfb2b3727e65c0f32761bfe1990182ce625358f8b5d217193869d5d1"
 ],
 [
  "real-porch.jpg",
  "public/m/real-porch.jpg",
  "6d6b2f5b65a98fad00ace85aa468743365dabfe6d4c1a2709d0b0405c3f9ddc2"
 ],
 [
  "real-porchs.jpg",
  "public/m/real-porchs.jpg",
  "d503704c47a55c312c1f7516f124f3fe58f5a92b8e5c1650f5a6c9a888f443d2"
 ]
];
for (const [name, out, sha] of FILES) {
  let ok = false;
  for (let i = 0; i < 6 && !ok; i++) {
    try {
      const r = await fetch(SRC + name, { cache: 'no-store' });
      if (r.ok) {
        const b = Buffer.from(await r.arrayBuffer());
        if (crypto.createHash('sha256').update(b).digest('hex') === sha) { fs.writeFileSync(out, b); ok = true; }
      }
    } catch (e) {}
    if (!ok) await new Promise((s) => setTimeout(s, 4000));
  }
  if (!ok) throw new Error('p17: could not get ' + name);
}
const EDITS = [
 [
  "['Roof cleaning & moss removal','Moss removed and the roof treated so it grows back slower, with footage from above so you can see the result.','From £595','p1s']",
  "['Roof cleaning & moss removal','Moss wash from £595, with no biocide. Our full roof clean adds low-pressure hot water, a biocide treatment and a two-year moss regrowth guarantee.','From £595','p1s','/roof-cleaning-bolton/']"
 ],
 [
  "'From £150','p20s']",
  "'From £150','p20s','/driveway-cleaning-bolton/']"
 ],
 [
  "'From £320','ba3a']",
  "'From £320','','/render-cleaning-bolton/']"
 ],
 [
  "['Gutters & roofline','Gutters cleared with a high-reach vacuum, downpipes checked, and fascias and soffits washed. Camera footage of every run.','From £135','p9s']",
  "['Gutters & roofline','Gutters cleared with a high-reach vacuum and downpipes checked, with camera footage of every run. Free window clean included. Soffit washing is an optional add-on.','From £120','p9s','/gutter-cleaning-bolton/']"
 ],
 [
  "'On request','p8s']",
  "'On request','p8s','/window-cleaning-bolton/']"
 ],
 [
  "'On request','p57s']",
  "'On request','p57s','/commercial-exterior-cleaning/']"
 ],
 [
  "`<div class='svc rv'><i>0${i+1}</i>",
  "`<a class='svc rv' href='${s[4]}' style='color:inherit;text-decoration:none'><i>0${i+1}</i>"
 ],
 [
  "<img src='/m/${s[3]}.webp' alt='' loading='lazy'></div>`",
  "${s[3]?`<img src='/m/${s[3]}.webp' alt='' loading='lazy'>`:''}</a>`"
 ],
 [
  "[31,'roof','Porch roof and roofline after cleaning',.75]",
  "[31,'roof','Porch roof and roofline, before',.75]"
 ],
 [
  "[29,'roof','Clean porch roof and render',.75]",
  "[29,'roof','Porch roof after cleaning',.75]"
 ],
 [
  "var BA=['Block paving driveway','Roof moss removal','Render soft wash','Stone paving'];",
  "var BA=[];"
 ],
 [
  "var BB=['Block paving driveway','Sandstone patio','Rendered gable','Tiled roof','Timber decking','Gutter clear','Commercial unit','Hotel entrance'];",
  "var BB=[['Porch roof moss removal','real-porch.jpg','real-porchs.jpg'],['Slate patio flags','p6.webp','p6s.webp'],['Slate water feature','p17.webp','p17s.webp']];"
 ],
 [
  "data-full='/m/bb${i+1}.jpg' data-cap='${t}, before and after'><img src='/m/bb${i+1}s.jpg' alt='${t} before and after cleaning' loading='lazy'><span>${t}</span>",
  "data-full='/m/${t[1]}' data-cap='${t[0]}, before and after'><img src='/m/${t[2]}' alt='${t[0]} before and after cleaning' loading='lazy' style='object-position:left top'><span>${t[0]}</span>"
 ],
 [
  "$('ba2').innerHTML=BB.map(function(t,i){return `<button type='button' class='z one'",
  "$('ba2').innerHTML=BB.map(function(t,i){return `<button type='button' class='z one' style='aspect-ratio:3/2'"
 ],
 [
  "$('revs').innerHTML=",
  "$('ba').style.display='none';$('ba2').style.cssText='margin-top:0;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr))';\n$('revs').innerHTML="
 ]
];
let a = fs.readFileSync('public/a.js', 'utf8');
for (const [f, r] of EDITS) {
  if (a.split(f).length !== 2) throw new Error('p17: a.js text not found once: ' + f.slice(0, 60));
  a = a.split(f).join(r);
}
fs.writeFileSync('public/a.js', a);
for (const n of [1, 2, 3, 4]) for (const x of ['a', 'b']) fs.rmSync(`public/m/ba${n}${x}.webp`, { force: true });
for (let n = 1; n <= 8; n++) for (const x of ['', 's']) fs.rmSync(`public/m/bb${n}${x}.jpg`, { force: true });
console.log('p17: homepage video, real before/afters and service links applied');
