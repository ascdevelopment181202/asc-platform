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
  "['Gutters & roofline','Gutters cleared with a high-reach vacuum and downpipes checked, with camera footage of every run. Soffit washing is an optional add-on.','From £120','p9s','/gutter-cleaning-bolton/']"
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

// ---- Part 2: Paul's meeting of 28 Dec 2026 (via Ayush). Christmas theme off, New Year 30 roofs in 30 days campaign
// (ends 31 Jan 2027), roof moss wash from £495 everywhere, 10% online booking offer off, online booking Thursdays and
// Fridays, shoot-day photos (p60 to p71) in the about, offer, services and gallery sections, porch phone shots out.
const FILES2 = [
 [
  "p60.webp",
  "public/m/p60.webp",
  "5d9b0889869476161216df8bd4b4adb76531381e635b5922f329ef72160fd627"
 ],
 [
  "p60s.webp",
  "public/m/p60s.webp",
  "e5e817a87508475efa0c8729090597470ebcc659afd09105b16037adb9547498"
 ],
 [
  "p61.webp",
  "public/m/p61.webp",
  "52ba6d064ae9afc8f60a0f542e465e41df1727a99a6f8e40a01a57904c49d971"
 ],
 [
  "p61s.webp",
  "public/m/p61s.webp",
  "be7c37b1481426447bfd3925a3313ba5dfd19855309a05ddd017c43e1e060254"
 ],
 [
  "p62.webp",
  "public/m/p62.webp",
  "e91f4cc2ed92fdcc886955d480db8a8920cd64e50e6c927745b5912b78dc84d5"
 ],
 [
  "p62s.webp",
  "public/m/p62s.webp",
  "8d69770bf08fd88a792d99246effbff4e965a5856c77693d15c1799eaae5c34f"
 ],
 [
  "p63.webp",
  "public/m/p63.webp",
  "ccda9cf3996164012b546754de917ff1ec002d75c6f2b48463143956869ccb1a"
 ],
 [
  "p63s.webp",
  "public/m/p63s.webp",
  "d8430183b36081c6c13884b8278da58e00dcc0522d831ec11247e7e003259a5c"
 ],
 [
  "p64.webp",
  "public/m/p64.webp",
  "be6c222dfb0b4d3456c61782b7c936e35cc6367750556df633e473b43c80d813"
 ],
 [
  "p64s.webp",
  "public/m/p64s.webp",
  "a4f2a3ac85623d1fb7e288b0115f6caf0860d9aad6864776d07e1ccd5f3bec75"
 ],
 [
  "p65.webp",
  "public/m/p65.webp",
  "8224280b40af6d61971695b6438c6992376cce4bea4f6ade93e96bc1313ec963"
 ],
 [
  "p65s.webp",
  "public/m/p65s.webp",
  "b9151f3e9132962afe3a602e2b4409213a2434e7092cc8df69518c9544ff42c9"
 ],
 [
  "p66.webp",
  "public/m/p66.webp",
  "8849341f1b3122e92a6305348d511fe3b3673d862f7be193beb89489c16309aa"
 ],
 [
  "p66s.webp",
  "public/m/p66s.webp",
  "5b6383f80e7d17952cf2b8528fd5a7741a977f31cd8e09dfae814c3e38bddd1e"
 ],
 [
  "p67.webp",
  "public/m/p67.webp",
  "16fd91249fa3367ef64fe5a0c4bae973c3c08e2aed2e63e8082f8d0a70830069"
 ],
 [
  "p67s.webp",
  "public/m/p67s.webp",
  "1ff09b536e8ff7091664d219ec37f204e9cbf10671158540242454680e467488"
 ],
 [
  "p68.webp",
  "public/m/p68.webp",
  "a4213d18aa91d29aee8492133585fbb9b82a8a16e1444cb69607cde20b4cd007"
 ],
 [
  "p68s.webp",
  "public/m/p68s.webp",
  "5fa4a5376370180a4800ea301e1c311bb84c3f300168c4558e98ddc70f2f5ec0"
 ],
 [
  "p69.webp",
  "public/m/p69.webp",
  "9450891df6a231cb8a050b90b50e661dbba4f4d8adae53d96cd518c6151f19e9"
 ],
 [
  "p69s.webp",
  "public/m/p69s.webp",
  "599211f12ebf814ded838d642e90f72aa8f7bc65bfce565e9c5ba8767a943103"
 ],
 [
  "p70.webp",
  "public/m/p70.webp",
  "668c4cedd7f1b7dcd1859d3f70dfd5b54bd86ca44b973dfdd1234b9608d9c169"
 ],
 [
  "p70s.webp",
  "public/m/p70s.webp",
  "a0dfbdc0718b922583096a35281c95af88164357ab88bb4c9d1e85b7da417311"
 ],
 [
  "p71.webp",
  "public/m/p71.webp",
  "a632843f40eae7f167334427888aa2ef5bf84d6604e3b621f77440fcf43cb057"
 ],
 [
  "p71s.webp",
  "public/m/p71s.webp",
  "35abc4993b48c19364b389b0d89699257bde44e2f602766caa9c707a8dca1f89"
 ]
];
for (const [name, out, sha] of FILES2) {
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
const swap = (file, edits) => {
  let t = fs.readFileSync(file, 'utf8');
  for (const [f, r] of edits) {
    if (t.split(f).length !== 2) throw new Error('p17 part 2: text not found once in ' + file + ': ' + f.slice(0, 60));
    t = t.split(f).join(r);
  }
  fs.writeFileSync(file, t);
};
swap('public/index.html', [
 [
  "<svg class='lights' viewBox='0 0 1440 26' preserveAspectRatio='none' aria-hidden='true'><path d='M0 4 Q90 22 180 4 T360 4 T540 4 T720 4 T900 4 T1080 4 T1260 4 T1440 4' fill='none' stroke='rgba(40,30,20,.55)' stroke-width='1.2' vector-effect='non-scaling-stroke'/></svg>",
  ""
 ],
 [
  "<div class='bulbs' aria-hidden='true'></div>",
  ""
 ],
 [
  "<svg class='hat' viewBox='0 0 64 52' aria-hidden='true'><path d='M8 40C14 22 26 8 44 6c8-1 13 4 12 11l-3 10c-2-6-6-9-11-8-9 2-15 10-20 21z' fill='#b3202b'/><path d='M44 6c8-1 13 4 12 11l-3 10c-1-4-3-7-6-8 2-5 1-10-3-13z' fill='#8e1520'/><rect x='3' y='37' width='34' height='11' rx='5.5' transform='rotate(-8 20 42)' fill='#f7f4ee'/><circle cx='54' cy='30' r='6' fill='#f7f4ee'/></svg>",
  ""
 ],
 [
  "<canvas id='snow' aria-hidden='true'></canvas>",
  ""
 ],
 [
  "<a class='xbar' href='#xmas'><span><b>Included</b> A drone roof inspection with every full roof clean, once booked.</span><u>See what's included</u></a>",
  "<a class='xbar' href='#xmas'><span><b>Happy New Year</b> 30 roofs in 30 days: roof moss wash from £495 this January.</span><u>See details</u></a>"
 ],
 [
  "<div class='ocard rv'>\n<div class='oimg'><img src='/m/p1.webp' alt='Paul cleaning a roof from a scaffold tower in Bolton' loading='lazy'><span class='vtag'><i></i>One of our roof jobs</span></div>\n<div class='obody'><svg class='tree' viewBox='0 0 120 160' aria-hidden='true'><path d='M60 8l4 9 10 1-8 6 3 10-9-6-9 6 3-10-8-6 10-1z' fill='currentColor'/><path d='M60 34 30 78h14L20 112h18L8 146h104L82 112h18L76 78h14z' fill='none' stroke='currentColor' stroke-width='2.5' stroke-linejoin='round'/><path d='M54 146v12h12v-12' fill='none' stroke='currentColor' stroke-width='2.5'/><circle cx='48' cy='96' r='3.5' fill='currentColor'/><circle cx='74' cy='124' r='3.5' fill='currentColor'/><circle cx='64' cy='70' r='3' fill='currentColor'/><circle cx='40' cy='130' r='3' fill='currentColor'/></svg>\n<span class='mono'>Included with your clean</span>\n<h2 class='h2'>A little more <em>with every job.</em></h2>\n<p>Our full roof clean uses low-pressure hot water and a biocide treatment, with a two-year moss regrowth guarantee. Once you have booked and paid your deposit, a drone inspection of your roof is included.</p>\n<ul class='olist'>\n<li><b>Drone roof inspection, with a full roof clean once booked and deposit paid</b><span>Included</span></li>\n<li><b>Soffit wash, optional add-on to a gutter clean</b><span>From £60</span></li>\n</ul>\n<div class='ctas'><a class='btn' href='#contact'>Get my free quote</a><a class='btn ln' href='https://wa.me/447549064190?text=Hi%20Paul%2C%20I%27d%20like%20a%20quote%20please.' target='_blank' rel='noopener'>WhatsApp us</a></div>\n</div></div>\n",
  "<div class='ocard rv'>\n<div class='oimg'><img src='/m/p62.webp' alt='Paul Dorning cleaning a slate roof with low-pressure hot water' loading='lazy'><span class='vtag'><i></i>Hot water roof clean</span></div>\n<div class='obody'>\n<span class='mono'>Happy New Year from Refresh Revive</span>\n<h2 class='h2' id='offt'>30 roofs in <em>30 days.</em></h2>\n<p id='offx'>This January we are aiming to clean 30 roofs in 30 days across Bolton and the North West. A roof moss wash starts from £495. Book before 31 January 2027.</p>\n<p>Our full roof clean uses low-pressure hot water and a biocide treatment, with a two-year moss regrowth guarantee. Once you have booked and paid your deposit, a drone inspection of your roof is included.</p>\n<ul class='olist'>\n<li><b>Roof moss wash, no biocide</b><span>From £495</span></li>\n<li><b>Drone roof inspection, with a full roof clean once booked and deposit paid</b><span>Included</span></li>\n<li><b>Soffit wash, optional add-on to a gutter clean</b><span>From £60</span></li>\n</ul>\n<div class='ctas'><a class='btn' href='#contact'>Get my roof quote</a><a class='btn ln' href='https://wa.me/447549064190?text=Hi%20Paul%2C%20I%27d%20like%20a%20roof%20quote%20please.' target='_blank' rel='noopener'>WhatsApp us</a></div>\n</div></div>\n"
 ],
 [
  "<aside class='pop' id='pop' aria-labelledby='popt' hidden><svg class='robin' viewBox='0 0 60 48' aria-hidden='true'><path d='M6 30c4-2 9-3 13-2l-7 9c-3-1-5-3-6-7z' fill='#5b3d25'/><ellipse cx='30' cy='28' rx='16' ry='13' fill='#7a5233'/><circle cx='40' cy='18' r='9' fill='#7a5233'/><path d='M34 22c6 0 12 4 12 11 0 6-6 9-12 8-6-1-9-5-8-10 1-5 4-9 8-9z' fill='#d2582c'/><path d='M48 17l7 2-7 2z' fill='#3a2a1c'/><circle cx='43' cy='16' r='1.7' fill='#151515'/><path d='M24 40l-1 6M31 41l1 5' stroke='#3a2a1c' stroke-width='1.6' stroke-linecap='round'/><path d='M14 26c6-6 14-7 20-4-6 1-12 4-16 9z' fill='#5b3d25'/></svg>\n<button class='px' id='popx' aria-label='Close offer'><svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2'><path d='M6 6l12 12M18 6L6 18'/></svg></button>\n<span class='mono'>Included with a full roof clean</span>\n<h3 id='popt'>Drone roof inspection</h3>\n<p>Once your full roof clean is booked and the deposit is paid, we fly our drone over your roof to help plan the work. Gutter cleaning is from £120 for a terraced house.</p>\n<a class='btn' href='#contact' id='popgo'>Get my free quote</a>\n</aside>",
  "<aside class='pop' id='pop' aria-labelledby='popt' hidden><button class='px' id='popx' aria-label='Close offer'><svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2'><path d='M6 6l12 12M18 6L6 18'/></svg></button>\n<span class='mono'>Happy New Year</span>\n<h3 id='popt'>30 roofs in 30 days</h3>\n<p>Roof moss wash from £495 this January, with a free written quote, normally within one working day. Book before 31 January 2027.</p>\n<a class='btn' href='#contact' id='popgo'>Get my roof quote</a>\n</aside>"
 ],
 [
  "<div class='pics rv'><img src='/m/p57.webp' alt='The Refresh Revive van on a cobbled drive' loading='lazy'><img src='/m/p18s.webp' alt='The team setting up equipment beside the van' loading='lazy'></div>",
  "<div class='pics rv'><img src='/m/p61.webp' alt='The Refresh Revive van on a cobbled drive' loading='lazy'><img src='/m/p60.webp' alt='Paul Dorning, director of Refresh Revive, with the van' loading='lazy'></div>"
 ],
 [
  "<a class='qbook' id='qbook' href='https://app.ascdev.tech/b/ac67c38a8602e85d' target='_blank' rel='noopener' hidden>Pick your day and time</a>",
  "<a class='qbook' id='qbook' href='https://app.ascdev.tech/b/ac67c38a8602e85d' target='_blank' rel='noopener' hidden>Pick a Thursday or Friday</a>"
 ],
 [
  "<div class='qnav'><button type='button' class='qback' data-go='back'>Back</button><button type='button' class='qgo' data-go='book'>",
  "<p class='qbk'>Online booking is for Thursdays and Fridays. For Monday to Wednesday, call Paul on 07549 064190.</p><div class='qnav'><button type='button' class='qback' data-go='back'>Back</button><button type='button' class='qgo' data-go='book'>"
 ]
]);
swap('public/index.html', [["<h3 id='qofh'>Book online and get 10% off</h3><p id='qofp'>Book your visit online before 31 January 2027 and we will take 10% off your guide price.</p><button type='button' class='qgo' id='qofgo'>Book with 10% off</button><button type='button' class='qalt' id='qofno'>No thanks</button><small>Online bookings made through this form before 31 January 2027. Prices subject to inspection.</small>", "<h3 id='qofh'></h3><p id='qofp'></p><button type='button' class='qgo' id='qofgo' hidden></button><button type='button' class='qalt' id='qofno' hidden></button>"]]);
swap('public/a.js', [
 [
  "var GD=[[1,'roof','Roof moss removal from a scaffold tower',1.365],[23,'roof','Porch roof, before',.75],[25,'roof','Porch roof, after',.75],[34,'roof','Tower access for a full roof clean',.75],[26,'roof','Porch roof thick with moss, before',.75],[27,'roof','Porch roof cleared',.75],[30,'roof','Brushing a porch roof by pole',.562],[20,'patio','Slate and porcelain patio after cleaning',.75],[21,'patio','Slate patio, mid clean',.75],[22,'patio','Slate water feature after cleaning',.75],[0,'stone','Stone cills and canopy cleaned',.75],[8,'stone','Reaching the upper cills with a water-fed pole',.75],[57,'team','The Refresh Revive van',1.333],[14,'roof','Porch roof moss removal in progress',.759],[31,'roof','Porch roof and roofline, before',.75],[15,'patio','Slate patio after cleaning',.75],[13,'patio','Water feature, before and after',1.506],[9,'stone','Stone cills and brickwork after cleaning',1.153],[2,'stone','Roofline and stone cills',.883],[29,'roof','Porch roof after cleaning',.75],[16,'patio','Slate flags, mid clean',.75],[6,'patio','Slate flags, before and after',1.844],[17,'patio','Water feature, before and after',1.506],[56,'team','Fully equipped for every surface',1.333],[5,'roof','Tiled canopy and gutter after cleaning',.75],[3,'roof','Porch canopy and stone cills after cleaning',.75],[11,'stone','Stone cills restored',.75],[7,'patio','Patch test on a flagged path',.75],[18,'team','Setting up on site',.75],[58,'team','On the road across the North West',1.333]];",
  "var GD=[[62,'roof','Low-pressure hot water roof clean on slate',.667],[64,'roof','Slate garage roof with moss, before',1.5],[63,'roof','Steam lifting moss from the slates',.667],[65,'roof','Slates part cleaned, moss lifting',.667],[66,'roof','Slate roof after cleaning',.667],[67,'roof','Treating a slate roof from above',.729],[1,'roof','Roof moss removal from a scaffold tower',1.365],[20,'patio','Slate and porcelain patio after cleaning',.75],[21,'patio','Slate patio, mid clean',.75],[22,'patio','Slate water feature after cleaning',.75],[0,'stone','Stone cills and canopy cleaned',.75],[8,'stone','Reaching the upper cills with a water-fed pole',.75],[60,'team','Paul Dorning, director, with the van',.75],[61,'team','The Refresh Revive van',.667],[68,'roof','Setting up the gutter vacuum',.667],[69,'roof','Clearing a gutter with the vacuum pole',.667],[15,'patio','Slate patio after cleaning',.75],[13,'patio','Water feature, before and after',1.506],[9,'stone','Stone cills and brickwork after cleaning',1.153],[2,'stone','Roofline and stone cills',.883],[16,'patio','Slate flags, mid clean',.75],[6,'patio','Slate flags, before and after',1.844],[17,'patio','Water feature, before and after',1.506],[70,'team','Window cleaning with a water-fed pole',.667],[71,'team','Setting up for a roof clean',.756],[5,'roof','Tiled canopy and gutter after cleaning',.75],[11,'stone','Stone cills restored',.75],[7,'patio','Patch test on a flagged path',.75],[56,'team','Fully equipped for every surface',1.333],[58,'team','On the road across the North West',1.333]];"
 ],
 [
  "'p1s','/roof-cleaning-bolton/'",
  "'p62s','/roof-cleaning-bolton/'"
 ],
 [
  "var BB=[['Porch roof moss removal','real-porch.jpg','real-porchs.jpg'],",
  "var BB=["
 ]
]);
swap('public/q.js', [
 [
  "t:'from '+gbp(595),a:595",
  "t:'from '+gbp(495),a:495"
 ],
 [
  "OFFER_END=new Date('2027-02-01T00:00:00Z').getTime()",
  "OFFER_END=0"
 ],
 [
  "'<li><b>Now</b>Pick a day and time for Paul to come out, using the button below.</li>",
  "'<li><b>Now</b>Pick a Thursday or Friday for Paul to come out, using the button below. For Monday to Wednesday, call 07549 064190.</li>"
 ]
]);
fs.appendFileSync('public/s.css', "\n/* p17 part 2, 28 Dec 2026: New Year, no Christmas red */\n.xbar{background:var(--char)}.xbar b{color:var(--hi2)}.qbk{font-size:13px;line-height:1.45;color:var(--txt);margin:14px 0 0}.olist span{color:var(--hi2)}.pop .mono{color:var(--hiT)}\n");
fs.appendFileSync('public/x.js', "\n/* p17 part 2: the January roof campaign ends on 1 Feb 2027 */\n(function(){if(Date.now()<Date.UTC(2027,1,1))return;var b=document.querySelector('.xbar');if(b)b.remove();var p=document.getElementById('pop');if(p)p.remove();var o=document.getElementById('offx');if(o)o.remove();var t=document.getElementById('offt');if(t)t.innerHTML='Roof cleaning, <em>done properly.</em>'})();\n");
// Roof moss wash from £495 on every built page, script and text file.
let n595 = 0;
(function walk(d) {
  for (const x of fs.readdirSync(d, { withFileTypes: true })) {
    const p = d + '/' + x.name;
    if (x.isDirectory()) { if (x.name !== 'm') walk(p); continue; }
    if (!/\.(html|js|txt|xml|json)$/.test(x.name)) continue;
    const t = fs.readFileSync(p, 'utf8');
    const u = t.replace(/£595/g, '£495').replace(/&pound;595/g, '&pound;495').replace(/(["']?(?:minPrice|price|lowPrice)["']?\s*:\s*["']?)595\b/g, '$1495');
    if (u !== t) { fs.writeFileSync(p, u); n595++; }
  }
})('public');
for (const f of ['public/index.html', 'public/a.js', 'public/q.js']) if (/£595/.test(fs.readFileSync(f, 'utf8'))) throw new Error('p17 part 2: £595 left in ' + f);
if (/class='hat'|id='snow'|class='bulbs'|10% off/.test(fs.readFileSync('public/index.html', 'utf8'))) throw new Error('p17 part 2: Christmas markup or 10% offer text left');
console.log('p17 part 2: New Year theme, 30 roofs in 30 days, £495 in ' + n595 + ' files, booking Thu and Fri, new photos');

// ---- Part 3: 'Watch us work' (Ayush, 28 Dec 2026). Seven new clips w1 to w7, cut from the finished reels and Paul's 4K
// drone footage, replace the old low-resolution reel1 to reel7.
for (const [name, out, sha] of [
 [
  "w1.mp4",
  "public/m/w1.mp4",
  "091d884fd635f6da1106951489748574a7d31be25a9159a115b0c031d9c6f78e"
 ],
 [
  "w1.jpg",
  "public/m/w1.jpg",
  "0a19e183b3e547b1bb50d219945cca24dd547b1c4e3d6eb2b1e4560d16df28b3"
 ],
 [
  "w2.mp4",
  "public/m/w2.mp4",
  "a38ccd663e3c92f2298497f7ad8848bb5e323dd7a7c9204432ffc6f77c3ce23c"
 ],
 [
  "w2.jpg",
  "public/m/w2.jpg",
  "b56e1fcba6efc163f034c923f212ae49f123e22288b0fe08819ebb389943b95a"
 ],
 [
  "w3.mp4",
  "public/m/w3.mp4",
  "56c04d31dbcdfa0daeba15766a4c5a7f1d8dcf9867943da8deeccb8731b8894e"
 ],
 [
  "w3.jpg",
  "public/m/w3.jpg",
  "76ceb0c80fb0cb5d2a73ef859a29cb22f6e5e12dbf38b13ed9bfba451b8f7b02"
 ],
 [
  "w4.mp4",
  "public/m/w4.mp4",
  "a14e5b23cd0d3b54e0611a48311cab7579d087d652ebe5a30d93a63458b2e047"
 ],
 [
  "w4.jpg",
  "public/m/w4.jpg",
  "51cd887da577fb1b29f8ed833fc37b949f29d85e7a1fc2e61976da685b5e831b"
 ],
 [
  "w5.mp4",
  "public/m/w5.mp4",
  "f23c25891aee0911bfa7b6729f26cfb1c390501c79cc3110ad06aa39ae98f535"
 ],
 [
  "w5.jpg",
  "public/m/w5.jpg",
  "1f5b873ca9dc2cff58cd15df5498415994660303d7158e29aa7bba1b671050b7"
 ],
 [
  "w6.mp4",
  "public/m/w6.mp4",
  "63f624f8c36b16dd3cab9dcaeb5077929451622e224336955a56a4da76018eea"
 ],
 [
  "w6.jpg",
  "public/m/w6.jpg",
  "7a85351ba6f0114fc53b8a8e01d690a4e826e4548f106aa2f7a29ae0afeafb6d"
 ],
 [
  "w7.mp4",
  "public/m/w7.mp4",
  "3a2c73eed4724d6f452e6daf9082ebb0ed46baf4b8e82d4d5bc650cf1a99fcc2"
 ],
 [
  "w7.jpg",
  "public/m/w7.jpg",
  "de16f4c42960e9bc648a9b5c2bffc591b6944f804dc80fbb0c4ae3b52a07ad4a"
 ]
]) {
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
swap('public/a.js', [
 [
  "var RD=[['Roof moss','Moss lifted from a garden building'],['Roof clean','Roof cleaning from the tower'],['Porch roof','Moss removal by pole'],['Stonework','Stone cills brought back'],['On site','Kitted out for every surface'],['Roof clean','Safe access, every time'],['The van','Arriving on site']];",
  "var RD=[['Roof clean','Steam lifting moss off slate'],['Stone path','A stone path coming back'],['Drone footage','Moss on a garage roof, from above'],['Gutters','Camera and vacuum in the gutter'],['Same roof','Half done, half to go'],['On site','What turns up at your house'],['Biocide','The last step of a full roof clean']];"
 ],
 [
  "poster='/m/reel${i+1}.jpg'><source src='/m/reel${i+1}.mp4'",
  "poster='/m/w${i+1}.jpg'><source src='/m/w${i+1}.mp4'"
 ]
]);
for (let n = 1; n <= 7; n++) for (const x of ['mp4', 'jpg']) fs.rmSync(`public/m/reel${n}.${x}`, { force: true });
console.log('p17 part 3: Watch us work, 7 new clips');

// ---- Part 4 (Ayush, 28 Dec 2026): gallery rebuilt from the shoot-day originals and high-resolution job photos (g1 to g24),
// nine before and afters lined up from job photos and drone frames (ba-*), booking any open day inside the form.
for (const [name, out, sha] of [
 [
  "g1.webp",
  "public/m/g1.webp",
  "d36c439613af1e5f995c3ea17fbdd57596d75b07a6f0554d7cb79d708d511ad2"
 ],
 [
  "g1s.webp",
  "public/m/g1s.webp",
  "30983ae5154fb2845738d3eaf5aaf030178576778aca1b32233bd38ae508d94f"
 ],
 [
  "g2.webp",
  "public/m/g2.webp",
  "06927e521f91d99e0b6684e46dc3fe71c2e5b18a0f013dd4dc513283881b644f"
 ],
 [
  "g2s.webp",
  "public/m/g2s.webp",
  "88dd190d85044228538deffe4db5e2f566f8a1850271e626aaa94ae5bb93611c"
 ],
 [
  "g3.webp",
  "public/m/g3.webp",
  "6bd5f2c1910e9db264cc6f52216585675b0930edcac144c5498f5b761ada7db4"
 ],
 [
  "g3s.webp",
  "public/m/g3s.webp",
  "1d626c66d04d9299443599e386427c6f4e2d59a20082dd6491a6255920d62468"
 ],
 [
  "g4.webp",
  "public/m/g4.webp",
  "b28631140f1bb741a37d4032c72db45dcb4c68fbeedd432514e055e1b24a8852"
 ],
 [
  "g4s.webp",
  "public/m/g4s.webp",
  "0d3d7e8a157c2fa1963ab2be059aeba747ba6063c06f1a9e4600a22b99a5bede"
 ],
 [
  "g5.webp",
  "public/m/g5.webp",
  "804acaad21305ab7d31f23a644ed4fd42a4b003434aa088a50a4050909b46a23"
 ],
 [
  "g5s.webp",
  "public/m/g5s.webp",
  "b97125cbd32da337bc13364acd39fbfc80e7dba20d9a8495cf427f8bc052f3c9"
 ],
 [
  "g6.webp",
  "public/m/g6.webp",
  "b23a8c9671c55c925a743b3805012d2104be54433d73d687c396ee6469bed5d3"
 ],
 [
  "g6s.webp",
  "public/m/g6s.webp",
  "35b72c49d9df7a220911f996944e74a54dd504859722db5168c2dde78e3a0aa6"
 ],
 [
  "g7.webp",
  "public/m/g7.webp",
  "a06b268388ec32ca41ce6639e64b9400d71d8f472cb6314a8feb4d59e640e4b1"
 ],
 [
  "g7s.webp",
  "public/m/g7s.webp",
  "14eedaf5896d959c262e707a02b63ef4869d8f4e1c94a72386c4275ea5c88e52"
 ],
 [
  "g8.webp",
  "public/m/g8.webp",
  "e81f23cd0e878203c371e4b74c8f8c044eadb1ff7d95df37939189f6b748ccc0"
 ],
 [
  "g8s.webp",
  "public/m/g8s.webp",
  "21ef91cee899e77b58c92986a5cfcbba8f986ebba78eb0eb13bee256cb4485b6"
 ],
 [
  "g9.webp",
  "public/m/g9.webp",
  "ed7b95bfed2e9e36256d6f9790b2970ed58800d698244c1dc981da30191a76fd"
 ],
 [
  "g9s.webp",
  "public/m/g9s.webp",
  "f9a7446e887ba5e55de49c8b07f6f77ad3d5716908e3c25d6d76da1d5c65f34c"
 ],
 [
  "g10.webp",
  "public/m/g10.webp",
  "acd342f37f72366f5bb3a3a0a206703ef13b59ad71d14026c47d592a9b36ea3e"
 ],
 [
  "g10s.webp",
  "public/m/g10s.webp",
  "445f705e8ea3e53afaca85d5eab172af729a45967aec5ddc639c75fcd1a013f5"
 ],
 [
  "g11.webp",
  "public/m/g11.webp",
  "caa4f6b7cbb9cee65256e60dbb85bee530be8f85f04561eb27f5372cec3eb298"
 ],
 [
  "g11s.webp",
  "public/m/g11s.webp",
  "eacf96b816e670a922de1468e530b089eaededc8ca9fbb9cdf5c3e86ebc294c8"
 ],
 [
  "g12.webp",
  "public/m/g12.webp",
  "7a5258724e3f0b1a7c8fa2ad184bb823c80c40aa73ac2c6bc00fa9c1bd339ec4"
 ],
 [
  "g12s.webp",
  "public/m/g12s.webp",
  "1155865b1dde5ae51ee4825b5f5e0e5db4314bac511e55be96934db3ed41024c"
 ],
 [
  "g13.webp",
  "public/m/g13.webp",
  "472d6896898f586549da20c4780a39d25c9166b21f9ff3828434e34ee5b85bb3"
 ],
 [
  "g13s.webp",
  "public/m/g13s.webp",
  "26d15ae696c2b2dd21733609ab216eb938a40d89802b0f3fbff75fa218086639"
 ],
 [
  "g14.webp",
  "public/m/g14.webp",
  "cf3ed222e557f8894b35baed1a5e6e251854988e040d896e502c5250d83c240d"
 ],
 [
  "g14s.webp",
  "public/m/g14s.webp",
  "12039ba77223636ae6b0322b0e244f65c11d734581151d556a1fb8499cce263f"
 ],
 [
  "g15.webp",
  "public/m/g15.webp",
  "3f25e4abc7504402d3709a6e1304230e62464c65c9dbcf80d71b1dd2519917a2"
 ],
 [
  "g15s.webp",
  "public/m/g15s.webp",
  "f7b2011e960407aba45c8905018e705111cb16725b02f985edfe0ae2ae3a1e73"
 ],
 [
  "g16.webp",
  "public/m/g16.webp",
  "53e10bd71ce2e785ab1ae05ce2d11310c72612612cf100b115ff8554b31b4f61"
 ],
 [
  "g16s.webp",
  "public/m/g16s.webp",
  "e854fd3d154fa451108173fe8d3b060eeb9d4edae587ccea7803e50422b0e15e"
 ],
 [
  "g17.webp",
  "public/m/g17.webp",
  "1d37e4e5d001493b9194f4e45c8498fb39ddbd89c47d530da416bb5da97f88ce"
 ],
 [
  "g17s.webp",
  "public/m/g17s.webp",
  "404b7646fffb0228a7689ea35b471ec77e2915312c8f99deec1958e7d9abba81"
 ],
 [
  "g18.webp",
  "public/m/g18.webp",
  "77cae18a56f3d954c964fd2289cd8b0517f8008ced785ac062e7325e5bc5273b"
 ],
 [
  "g18s.webp",
  "public/m/g18s.webp",
  "c749b12d0c684c7d9b85d58c3693f18feb985de7d7263d53015b922956f94d57"
 ],
 [
  "g19.webp",
  "public/m/g19.webp",
  "5f8e8805f8d451464c75f469254b4e51da3d02f2b7bc2b76e5b280a20bbc121c"
 ],
 [
  "g19s.webp",
  "public/m/g19s.webp",
  "7684ce0b2a1d6a63688c4eb65415ad7ac99b0202ce27c959c73b637d0792095a"
 ],
 [
  "g20.webp",
  "public/m/g20.webp",
  "0bbf700e3f1e39f9a86c930396fa72b901024b654e36dae39faebb98f29242df"
 ],
 [
  "g20s.webp",
  "public/m/g20s.webp",
  "0e71e083b4e84945b9ba32fe34b771d4f7e7fd1847d59d03bcc8664cd104e9aa"
 ],
 [
  "g21.webp",
  "public/m/g21.webp",
  "5a296119cbb95ba9b69e5540a1da7047727417dc7ef4eb2322afdaebe500f698"
 ],
 [
  "g21s.webp",
  "public/m/g21s.webp",
  "945e6589539f4ff06807cbb9d14052fe9a9e990d804ba3083c596a6ff6ba3685"
 ],
 [
  "g22.webp",
  "public/m/g22.webp",
  "f9901ee76fa7db17df3af7c80fb212b1de24676ae32046ed7a36367a93945695"
 ],
 [
  "g22s.webp",
  "public/m/g22s.webp",
  "282fc6274b4c3175f37c9a006ce676be6429f7925beef702cc806752486af8a5"
 ],
 [
  "g23.webp",
  "public/m/g23.webp",
  "0cab0316ab1e250f6cb706a323d6923ba9d44294d978fb13b5be80a81ebcfc75"
 ],
 [
  "g23s.webp",
  "public/m/g23s.webp",
  "0cfef0639d2ace117c74b83ed04bf0a1b1384090b1376f9e9f7b881a1e3556c4"
 ],
 [
  "g24.webp",
  "public/m/g24.webp",
  "5376b5e50bd37a2d7dfe1f04e660d2d470c1f4f268287cf7d26c51f14dec97cc"
 ],
 [
  "g24s.webp",
  "public/m/g24s.webp",
  "cf7898ae11c8dc2378d08b577075d4d760e7f4d4ce4e591e598b75af109ebb40"
 ],
 [
  "ba-drone.webp",
  "public/m/ba-drone.webp",
  "b0f83bac4f76705b999aa576f1301d6afe5bcf057de9dfa71d36a2d5bfa059fd"
 ],
 [
  "ba-drones.webp",
  "public/m/ba-drones.webp",
  "3180a60dcee30a02d0e4b32d77604dc313dbcebec3668fd0644a99158cb33ef1"
 ],
 [
  "ba-stones.webp",
  "public/m/ba-stones.webp",
  "b18ac24fd47972a473569e495e639267a97339d7d984b8deb3805f36f3a40239"
 ],
 [
  "ba-stoness.webp",
  "public/m/ba-stoness.webp",
  "54128787d30a30a17c1fc2038122526abe7afad999d8ee170435ab76c6d4cc63"
 ],
 [
  "ba-garage.webp",
  "public/m/ba-garage.webp",
  "957d0388b3fbe1df428f4dd7131f0b723b0adc428a363b7db21661a9393a1c63"
 ],
 [
  "ba-garages.webp",
  "public/m/ba-garages.webp",
  "a4f17719d713963212939beb7ce054fa292ef7ca33c2fddf82361dc8bcaf22db"
 ],
 [
  "ba-water.webp",
  "public/m/ba-water.webp",
  "992707e9932f99e95174d0ecef3e3e3ad4ac35929e91929789b873bc5d3438e9"
 ],
 [
  "ba-waters.webp",
  "public/m/ba-waters.webp",
  "e0518761ec20125ea6f66a6a6b65e7a7ef5765a582dedc2156a8dfc37a5d7faa"
 ],
 [
  "ba-porch.webp",
  "public/m/ba-porch.webp",
  "b6bc26b4f12acfed200143ce3c144fe96dde6732508e850ce0e47ddbbb572d8f"
 ],
 [
  "ba-porchs.webp",
  "public/m/ba-porchs.webp",
  "250696184aacd150a474e36514489ab89b7cd7876a86c983e4a706f8f63d4d74"
 ],
 [
  "ba-patio.webp",
  "public/m/ba-patio.webp",
  "2b77cfb6a3c8ca2a0c9af011f9563813a78a56f7c88ec476b491c272acdd9782"
 ],
 [
  "ba-patios.webp",
  "public/m/ba-patios.webp",
  "88b7232b51160c0927519b1ee5a2d7c318aa03b59cdd2d2c637f67de9369d9e3"
 ],
 [
  "ba-brick.webp",
  "public/m/ba-brick.webp",
  "4eed6de1b592ff96faac652aa246cc4139294cc9ddbd4774bcf825589841c494"
 ],
 [
  "ba-bricks.webp",
  "public/m/ba-bricks.webp",
  "cd5c3cbf63ed845ba8c14023e7b0c0fc22db155384c92d510344b1131697f940"
 ],
 [
  "ba-tiles.webp",
  "public/m/ba-tiles.webp",
  "8dd7b5b815834da75fff73a27d8ae11c833ecbdf72560d222f133b9144ae4066"
 ],
 [
  "ba-tiless.webp",
  "public/m/ba-tiless.webp",
  "5b29182f3400efefa2c2f4c88444be731a5eb97da3655e8902a9300c1726699c"
 ],
 [
  "ba-edge.webp",
  "public/m/ba-edge.webp",
  "889af3b5466c39d12d06e737ddd974d922afc82b16aca045f3637a398ec7b0ea"
 ],
 [
  "ba-edges.webp",
  "public/m/ba-edges.webp",
  "e2879f5057d30d2b75689df855ce9d4d9940c415408500bf97043cb407db9109"
 ]
]) {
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
swap('public/a.js', [
 [
  "var GD=[[62,'roof','Low-pressure hot water roof clean on slate',.667],[64,'roof','Slate garage roof with moss, before',1.5],[63,'roof','Steam lifting moss from the slates',.667],[65,'roof','Slates part cleaned, moss lifting',.667],[66,'roof','Slate roof after cleaning',.667],[67,'roof','Treating a slate roof from above',.729],[1,'roof','Roof moss removal from a scaffold tower',1.365],[20,'patio','Slate and porcelain patio after cleaning',.75],[21,'patio','Slate patio, mid clean',.75],[22,'patio','Slate water feature after cleaning',.75],[0,'stone','Stone cills and canopy cleaned',.75],[8,'stone','Reaching the upper cills with a water-fed pole',.75],[60,'team','Paul Dorning, director, with the van',.75],[61,'team','The Refresh Revive van',.667],[68,'roof','Setting up the gutter vacuum',.667],[69,'roof','Clearing a gutter with the vacuum pole',.667],[15,'patio','Slate patio after cleaning',.75],[13,'patio','Water feature, before and after',1.506],[9,'stone','Stone cills and brickwork after cleaning',1.153],[2,'stone','Roofline and stone cills',.883],[16,'patio','Slate flags, mid clean',.75],[6,'patio','Slate flags, before and after',1.844],[17,'patio','Water feature, before and after',1.506],[70,'team','Window cleaning with a water-fed pole',.667],[71,'team','Setting up for a roof clean',.756],[5,'roof','Tiled canopy and gutter after cleaning',.75],[11,'stone','Stone cills restored',.75],[7,'patio','Patch test on a flagged path',.75],[56,'team','Fully equipped for every surface',1.333],[58,'team','On the road across the North West',1.333]];",
  "var GD=[[1,'roof','Hot water lifting moss off slate',0.667],[2,'team','Paul Dorning with the van',1.467],[3,'patio','Porcelain and slate patio after cleaning',0.75],[4,'roof','Slate garage roof with moss, before',1.5],[5,'roof','The same slate roof after cleaning',0.607],[6,'gutter','Clearing a gutter with the vacuum pole',0.667],[7,'patio','Slate patio and stepping stones, finished',0.75],[8,'roof','Working along the ridge from the ground',0.667],[9,'team','Van open and hoses out',0.756],[10,'patio','Slate seating area after cleaning',0.75],[11,'gutter','High-reach gutter vacuum',0.667],[12,'roof','Checking the slates up close',0.762],[13,'patio','Porcelain stepping stones after cleaning',0.75],[14,'roof','Treating a slate roof',0.685],[15,'team','Water-fed pole in use',0.667],[16,'team','Set up on a cobbled drive',1.662],[17,'roof','Slates part cleaned, moss lifting',0.667],[18,'patio','Slate patio after cleaning',0.75],[19,'gutter','Camera fixed to the gutter pole',0.667],[20,'roof','Getting the surface cleaner ready',0.667],[21,'patio','Fire bowl patio after cleaning',0.75],[22,'roof','Reaching the ridge on the pole',0.667],[23,'gutter','Gutter vacuum ready to go',0.667],[24,'team','The Refresh Revive van',0.855]];"
 ],
 [
  "data-full='/m/p${g[0]}.webp'",
  "data-full='/m/g${g[0]}.webp'"
 ],
 [
  "<img src='/m/p${g[0]}s.webp'",
  "<img src='/m/g${g[0]}s.webp'"
 ],
 [
  "var BB=[['Slate patio flags','p6.webp','p6s.webp'],['Slate water feature','p17.webp','p17s.webp']];",
  "var BB=[['Slate roof, seen from the drone','ba-drone.webp','ba-drones.webp'],['Porcelain stepping stones','ba-stones.webp','ba-stoness.webp'],['Garage roof moss removal','ba-garage.webp','ba-garages.webp'],['Water feature and slate patio','ba-water.webp','ba-waters.webp'],['Porch roof moss removal','ba-porch.webp','ba-porchs.webp'],['Slate patio, half cleaned','ba-patio.webp','ba-patios.webp'],['Porch tiles and gutter','ba-brick.webp','ba-bricks.webp'],['Tiled roof, half cleaned','ba-tiles.webp','ba-tiless.webp'],['Grass cleared from the roof edge','ba-edge.webp','ba-edges.webp']];"
 ]
]);
swap('public/index.html', [
 [
  "<button aria-pressed='false' data-f='stone'>Stonework</button>",
  "<button aria-pressed='false' data-f='gutter'>Gutters</button>"
 ],
 [
  "<p class='rv d2'>Photos taken on our own jobs, before we started and after we finished. Tap any result to view it larger.</p>",
  "<p class='rv d2'>Our own jobs, before we started, part way through and after we finished. Tap any result to view it larger.</p>"
 ],
 [
  "<p class='qbk'>Online booking is for Thursdays and Fridays. For Monday to Wednesday, call Paul on 07549 064190.</p>",
  "<p class='qbk'>Pick a day and time that suits you, Monday to Saturday. Rather message? <a data-wa href='https://wa.me/447549064190' target='_blank' rel='noopener'>WhatsApp Paul</a>.</p>"
 ],
 [
  "hidden>Pick a Thursday or Friday</a>",
  "hidden>Pick your day and time</a>"
 ],
 [
  "<div class='qdbtns'>",
  "<div class='qpick' id='qpick' hidden aria-live='polite'></div>\n<div class='qdbtns'>"
 ],
 [
  "</svg>Send more photos on WhatsApp</a>",
  "</svg>Message us on WhatsApp</a>"
 ],
 [
  "porcelain, cleaned, treated and re-sanded where needed.",
  "porcelain, cleaned and treated so moss comes back slower. Joint re-sanding is an optional extra."
 ]
]);
swap('public/q.js', [
 [
  "var bk=document.getElementById('qbook');bk.hidden=false;",
  "if(sent)window.rrPick(d,extra);"
 ],
 [
  "'<li><b>Now</b>Pick a Thursday or Friday for Paul to come out, using the button below. For Monday to Wednesday, call 07549 064190.</li><li><b>Today</b>Paul looks over your request and confirms the price.</li>'",
  "'<li><b>Now</b>Pick a day and time for Paul to come out.</li><li><b>Today</b>Paul looks over your request and confirms the price.</li>'"
 ],
 [
  "(sent the booking link)",
  "(day and time picked in the form)"
 ]
]);
fs.appendFileSync('public/q.js', "\n/* p17 part 4: pick a day and time inside the form (28 Dec 2026) */\nwindow.rrPick=function(d,extra){\nvar B='https://app.ascdev.tech/api/book',K='ac67c38a8602e85d',box=document.getElementById('qpick'),old=document.getElementById('qbook'),days=[],day=null,time=null;\nfunction el(t,c,x){var e=document.createElement(t);if(c)e.className=c;if(x)e.textContent=x;return e}\nfunction fail(){box.hidden=true;old.hidden=false}\nfunction load(note){box.hidden=false;box.innerHTML='';box.appendChild(el('p','qpl','Finding free times...'));\nvar ct=window.AbortController?new AbortController():null,to=setTimeout(function(){if(ct)ct.abort()},12000);\nfetch(B+'?t='+K,{signal:ct?ct.signal:undefined}).then(function(r){return r.json()}).then(function(j){clearTimeout(to);/* Paul reopens Mon 4 Jan 2027 */days=(j.days||[]).filter(function(x){return x.day>='2027-01-04'});if(!j.ok||!days.length)return fail();day=null;time=null;draw(note)},function(){clearTimeout(to);fail()})}\nfunction chips(list,cur,on){var w=el('div','qpk');list.forEach(function(x){var b=el('button','',x.label);b.type='button';b.setAttribute('aria-pressed',String(x===cur));b.onclick=function(){on(x)};w.appendChild(b)});return w}\nfunction draw(note){var a=box.querySelector('input'),keep=a?a.value:'';box.innerHTML='';\nif(note)box.appendChild(el('p','qpe',note));\nbox.appendChild(el('p','qph','Pick a day'));box.appendChild(chips(days,day,function(x){day=x;time=null;draw()}));\nif(day){box.appendChild(el('p','qph','Pick a time'));box.appendChild(chips(day.times,time,function(x){time=x;draw();var i=box.querySelector('input');if(i&&!i.value)i.focus({preventScroll:true})}))}\nif(time){var l=el('label','qpa','House number and street'),i=el('input');i.type='text';i.autocomplete='street-address';i.value=keep;i.maxLength=200;l.appendChild(i);box.appendChild(l);\nvar er=el('p','qpe');er.hidden=true;i.oninput=function(){er.hidden=true};er.setAttribute('role','alert');box.appendChild(er);\nvar go=el('button','qbook','Confirm '+day.label+' at '+time.label);go.type='button';box.appendChild(go);\ngo.onclick=function(){if(!i.value.trim()){er.textContent='Add your house number and street so Paul can find you.';er.hidden=false;i.focus();return}\ngo.disabled=true;go.textContent='Booking...';\nfetch(B,{method:'POST',body:JSON.stringify({t:K,day:day.day,time:time.time,name:d.name,phone:d.phone,email:d.email,address:i.value.trim()+(d.postcode?', '+d.postcode:''),what:(d.service||'Website booking')+'\\n'+d.message})}).then(function(r){return r.json()}).then(function(j){\nif(j.ok){box.innerHTML='';box.className='qpick ok';box.appendChild(el('p','qph','You are booked in'));box.appendChild(el('p','qpw',j.when||day.label+' at '+time.label));box.appendChild(el('p','qpl','We have sent you a text to confirm. Reply to it if you need to change anything.'));var nx=document.querySelector('#qdone .next');if(nx)nx.style.display='none';box.scrollIntoView({behavior:'smooth',block:'center'});return}\nif(j.code==='taken')return load(j.error);er.textContent=j.error||'That did not go through. Please try again or message us on WhatsApp.';er.hidden=false;go.disabled=false;go.textContent='Try again'},function(){er.textContent='That did not go through. Please try again or message us on WhatsApp.';er.hidden=false;go.disabled=false;go.textContent='Try again'})}}}\nload()};\n");
fs.appendFileSync('public/s.css', "\n/* p17 part 4: booking inside the form */\n@media(max-width:480px){.tiles{grid-template-columns:repeat(2,minmax(0,1fr))}.tile{padding:12px 8px 12px 10px;grid-template-columns:28px 1fr;column-gap:8px;min-height:58px}.tile .ti{width:28px;height:28px}.tile svg{width:18px;height:18px}.tile b{font-size:13.5px}.tile::after{width:16px;height:16px;top:-6px;right:-4px;margin:0}.tile:not(:has(input:checked))::after{opacity:0}}.qbk a{color:inherit;font-weight:700;text-decoration:underline;text-underline-offset:3px}.qpick{margin:4px 0 20px;padding:18px;border:1.5px solid var(--line);border-radius:16px;text-align:left;background:#fff}.qpick[hidden]{display:none}.qpick p{margin:0}.qpick .qph{font-weight:800;font-size:16px;margin:0 0 10px}.qpick .qpk+.qph{margin-top:18px}.qpk{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.qpk button{min-height:46px;padding:8px 4px;border:1.5px solid var(--line);border-radius:12px;background:#fff;color:var(--ink);font:600 14.5px/1.2 var(--sans);cursor:pointer}.qpk button:hover{border-color:var(--ink)}.qpk button[aria-pressed=true]{background:var(--ink);border-color:var(--ink);color:#fff}.qpa{display:block;margin-top:18px;font-weight:700;font-size:15px}.qpa input{display:block;width:100%;box-sizing:border-box;margin-top:8px;padding:14px;border:1.5px solid var(--line);border-radius:12px;font:500 16px var(--sans);background:#fff;color:var(--ink)}.qpick .qbook{width:100%;margin-top:14px;border:0;font:700 16px var(--sans);cursor:pointer}.qpick .qbook:disabled{opacity:.6}.qpick .qpe{color:#a51c27;font-weight:600;font-size:14.5px;margin:12px 0}.qpick .qpl{color:var(--txt);font-size:14.5px}.qpick.ok{text-align:center;border-color:#1f9d55}.qpick .qpw{font-weight:800;font-size:20px;margin-bottom:8px}#ba2 span{font-weight:700}@media(min-width:900px){#ba2{grid-template-columns:repeat(3,1fr)!important}}\n");
if (/Thursday/.test(fs.readFileSync('public/index.html', 'utf8') + fs.readFileSync('public/q.js', 'utf8'))) throw new Error('p17 part 4: old booking day wording left');
// Paul, 28 Dec 2026: gutters and roofs ahead of driveways until spring (end of March 2027), and joint re-sanding is an
// optional extra, not part of 'from £150'. To put driveways back in spring, change ORDER, the tile move and the menu move.
{
  let t = fs.readFileSync('public/a.js', 'utf8');
  const m = t.match(/var SV=(\[\[[\s\S]*?\]\]);/);
  if (!m) throw new Error('p17 part 4: services list not found');
  const sv = m[1].replace('cleaned, treated and re-sanded where needed.', 'cleaned and treated so moss comes back slower. Joint re-sanding is an optional extra.');
  if (sv === m[1]) throw new Error('p17 part 4: driveway card wording not found');
  const rows = sv.slice(1, -1).split(/(?<=\]),(?=\[)/);
  const ORDER = ['Roof cleaning', 'Gutters', 'Render', 'Driveways', 'Windows', 'Commercial'];
  const out = ORDER.map((k) => rows.find((r) => r.startsWith(`['${k}`)));
  if (rows.length !== ORDER.length || out.some((r) => !r)) throw new Error('p17 part 4: services order');
  fs.writeFileSync('public/a.js', t.replace(m[0], () => `var SV=[${out.join(',')}];`));
}
{
  let h = fs.readFileSync('public/index.html', 'utf8');
  const move = (re, after) => {
    const m = h.match(re);
    if (!m) throw new Error('p17 part 4: could not find ' + re);
    h = h.replace(m[0], () => '');
    const n = h.match(after);
    if (!n) throw new Error('p17 part 4: could not find ' + after);
    h = h.replace(n[0], () => n[0] + m[0]);
  };
  move(/<label class='tile'><input type='checkbox' name='svc' value='Gutters, fascias and soffits'>[\s\S]*?<\/label>\s*/, /<label class='tile'><input type='checkbox' name='svc' value='Roof cleaning'>[\s\S]*?<\/label>\s*/);
  move(/<li><a href='\/gutter-cleaning-bolton\/'>Gutter, fascia and soffit cleaning<\/a><\/li>/, /<li><a href='\/roof-cleaning-bolton\/'>Roof cleaning and moss removal<\/a><\/li>/);
  fs.writeFileSync('public/index.html', h);
}
for (const f of fs.readdirSync('public', { recursive: true })) {
  if (!/(\.html|a\.js|q\.js|llms\.txt)$/.test(f)) continue;
  const t = fs.readFileSync('public/' + f, 'utf8').match(/(treated,? and re-sanded|joints? (are )?re-sanded|re-sand block paving joints)[^.<]*/i);
  if (t) console.log('p17 part 4: check re-sanding wording in ' + f + ': ' + t[0]);
}
console.log('p17 part 4: new gallery, nine before and afters, booking inside the form');
