// post10: service pages and area pages, written only from Paul's confirmed facts. Linked from the footer, listed in the sitemap and llms.txt.
import fs from 'fs';

const S = 'https://refresh-revive-concept.vercel.app';
const T = 'f38cd05724d94a40', API = 'https://app.ascdev.tech';
const PHONE = '07549 064190', TEL = '07549064190', WA = 'https://wa.me/447549064190';
const BASE = { lat: 53.5846, lng: -2.437 }; // Nelson Mill, Bolton
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/'/g, '&#39;');
const miles = (lat, lng) => {
  const R = 3958.8, r = (d) => (d * Math.PI) / 180;
  const a = Math.sin(r(lat - BASE.lat) / 2) ** 2 + Math.cos(r(BASE.lat)) * Math.cos(r(lat)) * Math.sin(r(lng - BASE.lng) / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(a)));
};

const TRUST = [
  'Run by director Paul Dorning, who is on site for jobs',
  '5.0 on Google from 29 reviews',
  '£5m public liability insurance',
  'Photo, video and drone proof of every job',
  'Free written quote, normally within one working day',
];

const SERVICES = [
  {
    slug: 'roof-cleaning-bolton', name: 'Roof cleaning and moss removal', short: 'Roof cleaning', from: 450,
    title: 'Roof Cleaning and Moss Removal in Bolton | Refresh Revive',
    desc: 'Roof cleaning and moss removal in Bolton and the North West, from £450. Roofs treated so moss grows back slower, with drone footage of the result.',
    intro: 'Moss holds water against your tiles, lifts them over time and blocks gutters as it washes down. We remove it, then treat the roof so it grows back slower, and send you drone footage so you can see the result for yourself.',
    included: ['Moss removed from tiles, ridges and valleys', 'A treatment applied after cleaning so moss grows back slower', 'Gutters checked for debris that came off the roof', 'Drone footage of the finished roof'],
    how: ['Paul looks at the roof first and agrees the method with you before work starts.', 'Moss is removed and the roof cleaned.', 'The roof is treated to slow regrowth.', 'You get photos, video and drone footage when the job is done.'],
    faq: [
      ['How much does roof cleaning cost in Bolton?', 'Roof cleaning with moss removal starts from £450. The final price depends on the size, pitch and condition of the roof, and you get a free written quote before any work, normally within one working day.'],
      ['Will the moss come back?', 'Moss will always return eventually in the North West climate, but the treatment we apply after cleaning means it grows back slower.'],
      ['Can I see the roof before and after?', 'Yes. We send photo, video and drone footage of the finished roof, so you can see exactly what was done.'],
    ],
  },
  {
    slug: 'render-cleaning-bolton', name: 'Render soft washing', short: 'Render cleaning', from: 320,
    title: 'Render Cleaning and Soft Washing in Bolton | Refresh Revive',
    desc: 'Render soft washing in Bolton from £320. Green and black staining lifted from render, K-Rend and silicone finishes at low pressure, without damage.',
    intro: 'Green and black staining on render is algae and dirt that pressure washing can make worse, or even damage the finish. We soft wash at low pressure, which lifts the staining from render, K-Rend and silicone finishes without harming the surface.',
    included: ['Low-pressure soft wash suited to render, K-Rend and silicone finishes', 'Green and black staining lifted from walls', 'Method agreed with you before work starts', 'Photo and video proof of the finished walls'],
    how: ['Paul checks the type of render and its condition.', 'The method is agreed with you before anything starts.', 'Walls are soft washed at low pressure.', 'You get photos and video of the result.'],
    faq: [
      ['How much does render cleaning cost?', 'Render soft washing starts from £320, depending on the size of the property and the condition of the render. Every job gets a free written quote, normally within one working day.'],
      ['Will soft washing damage my render?', 'No. Soft washing uses low pressure, which is what render, K-Rend and silicone finishes need. It lifts staining without damaging the surface.'],
      ['Can you clean K-Rend and silicone render?', 'Yes. We soft wash render, K-Rend and silicone finishes.'],
    ],
  },
  {
    slug: 'driveway-cleaning-bolton', name: 'Driveway and patio cleaning', short: 'Driveway cleaning', from: 150,
    title: 'Driveway and Patio Cleaning in Bolton | Refresh Revive',
    desc: 'Driveway and patio cleaning in Bolton from £150. Block paving, tarmac, Indian sandstone and porcelain, cleaned, treated and re-sanded where needed.',
    intro: 'Driveways and patios go dark and slippery with moss, algae and weeds. We clean block paving, tarmac, Indian sandstone and porcelain, treat the surface, and re-sand block paving where the joints need it.',
    included: ['Block paving, tarmac, Indian sandstone and porcelain', 'Surface cleaned and treated', 'Block paving joints re-sanded where needed', 'Photo and video proof of the result'],
    how: ['Paul looks at the surface and agrees the method and price.', 'The driveway or patio is cleaned.', 'The surface is treated, and block paving re-sanded where needed.', 'You get before and after photos and video.'],
    faq: [
      ['How much does driveway cleaning cost in Bolton?', 'Driveway and patio cleaning starts from £150. The price depends on the size, the surface and its condition, and the written quote is free with no obligation.'],
      ['Do you re-sand block paving?', 'Yes, block paving joints are re-sanded where needed after cleaning.'],
      ['Which surfaces do you clean?', 'Block paving, tarmac, Indian sandstone and porcelain.'],
    ],
  },
  {
    slug: 'gutter-cleaning-bolton', name: 'Gutter, fascia and soffit cleaning', short: 'Gutter cleaning', from: 135,
    title: 'Gutter, Fascia and Soffit Cleaning in Bolton | Refresh Revive',
    desc: 'Gutter cleaning in Bolton from £135. Gutters cleared with a high-reach vacuum, downpipes checked, fascias and soffits washed, with camera footage of every run.',
    intro: 'Blocked gutters overflow down your walls and can cause damp. We clear them from the ground with a high-reach vacuum, check the downpipes, wash the fascias and soffits, and show you camera footage of every gutter run so you know the job is done.',
    included: ['Gutters cleared with a high-reach vacuum', 'Downpipes checked', 'Fascias and soffits washed', 'Camera footage of every gutter run'],
    how: ['Paul agrees what needs doing and the price.', 'Gutters are cleared with the high-reach vacuum.', 'Downpipes are checked and the roofline washed.', 'You get camera footage of every run.'],
    faq: [
      ['How much does gutter cleaning cost?', 'Gutter and roofline cleaning starts from £135, depending on the size of the property. You get a free written quote, normally within one working day.'],
      ['How do I know the gutters are clear?', 'We film every gutter run with a camera on the high-reach pole, so you can see them before and after.'],
      ['Do you clean fascias and soffits too?', 'Yes. Fascias and soffits are washed as part of the roofline clean.'],
    ],
  },
  {
    slug: 'window-cleaning-bolton', name: 'Window and conservatory cleaning', short: 'Window cleaning', from: 0,
    title: 'Window and Conservatory Cleaning in Bolton | Refresh Revive',
    desc: 'Pure water window cleaning and conservatory roof cleaning in Bolton and the North West. Free written quote, normally within one working day.',
    intro: 'We clean windows with pure water, and wash conservatory roofs back to clear, so more light gets in and the frames look new again.',
    included: ['Pure water window cleaning', 'Conservatory roofs washed back to clear', 'Frames and sills cleaned', 'Photo proof when finished'],
    how: ['Tell us what needs cleaning, or send a couple of photos.', 'You get a free written quote.', 'Windows and conservatory are cleaned with pure water.', 'You get photos of the finished job.'],
    faq: [
      ['How much does conservatory cleaning cost?', 'It depends on the size and condition of the conservatory. Send a couple of photos or fill in the quote form and you will get a free written quote, normally within one working day.'],
      ['What is pure water window cleaning?', 'Pure water has the minerals taken out, so it dries without leaving spots or streaks on the glass.'],
    ],
  },
  {
    slug: 'commercial-exterior-cleaning', name: 'Commercial exterior cleaning', short: 'Commercial cleaning', from: 0,
    title: 'Commercial Exterior Cleaning in Bolton and the North West | Refresh Revive',
    desc: 'Exterior cleaning for landlords, letting agents, property managers, apartment blocks and business premises across Greater Manchester, Lancashire and Cheshire.',
    intro: 'We work for landlords, letting agents, property managers, apartment blocks and commercial sites, including planned maintenance visits for forecourts and business premises, so your property always looks looked after.',
    included: ['Forecourts, car parks and walkways', 'Apartment blocks and communal areas', 'Render, roofline and gutters on commercial buildings', 'Planned maintenance visits on a schedule that suits you'],
    how: ['Tell us about the site and how often it needs cleaning.', 'Paul visits or reviews photos and agrees a written quote.', 'Work is carried out, with photo and video proof.', 'Planned visits keep the site clean year round.'],
    faq: [
      ['Do you work with letting agents and property managers?', 'Yes. We work for landlords, letting agents, property managers, apartment blocks and commercial sites.'],
      ['Can you do regular maintenance visits?', 'Yes, we offer planned maintenance visits for forecourts and business premises.'],
      ['Are you insured for commercial work?', 'Yes, we carry £5m public liability insurance.'],
    ],
  },
];

const AREAS = [
  { slug: 'exterior-cleaning-horwich', town: 'Horwich', lat: 53.6006, lng: -2.5496, near: 'Westhoughton and Bromley Cross' },
  { slug: 'exterior-cleaning-westhoughton', town: 'Westhoughton', lat: 53.5486, lng: -2.5292, near: 'Horwich and Wigan' },
  { slug: 'exterior-cleaning-bury', town: 'Bury', lat: 53.5933, lng: -2.2966, near: 'Ramsbottom and Harwood' },
  { slug: 'exterior-cleaning-wigan', town: 'Wigan', lat: 53.545, lng: -2.6325, near: 'Westhoughton and Chorley' },
  { slug: 'exterior-cleaning-chorley', town: 'Chorley', lat: 53.653, lng: -2.632, near: 'Horwich and Wigan' },
  { slug: 'exterior-cleaning-cheshire', town: 'Wilmslow, Alderley Edge, Altrincham and Hale', label: 'Cheshire', lat: 53.328, lng: -2.231, near: 'Bowdon and Manchester' },
];

const CSS = `:root{--ink:#0f0f0e;--paper:#f7f4ee;--bone:#efebe3;--txt:#4d4a44;--hi:#c9a55a;--line:rgba(15,15,14,.14)}
*{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font-family:'Archivo',system-ui,sans-serif;font-size:17px;line-height:1.65;-webkit-font-smoothing:antialiased}
a{color:inherit}.wrap{max-width:1040px;margin:0 auto;padding:0 clamp(20px,4vw,40px)}
header{border-bottom:1px solid var(--line);background:#fff}header .wrap{display:flex;align-items:center;justify-content:space-between;gap:16px;padding-top:14px;padding-bottom:14px}
.logo{display:flex;align-items:center;gap:10px;text-decoration:none;font-weight:800;letter-spacing:-.01em}.logo img{width:46px;height:auto}
.call{display:inline-flex;align-items:center;justify-content:center;background:var(--ink);color:var(--bone);padding:10px 18px;border-radius:999px;font-weight:700;text-decoration:none;white-space:nowrap}
.crumbs{font-size:13px;color:var(--txt);padding:22px 0 0}.crumbs a{text-decoration:none}
h1{font-weight:800;font-size:clamp(32px,5vw,54px);line-height:1.05;letter-spacing:-.02em;margin:14px 0 18px;text-transform:uppercase}
h2{font-weight:800;font-size:clamp(22px,3vw,30px);letter-spacing:-.01em;margin:44px 0 14px}
.lead{font-size:clamp(18px,2vw,21px);color:#2b2925;max-width:780px}
.price{display:inline-block;margin:6px 0 4px;padding:8px 14px;border-radius:10px;background:var(--bone);font-weight:700}
.trust{display:flex;flex-wrap:wrap;gap:8px;margin:22px 0 0;padding:0;list-style:none}.trust li{font-size:14px;padding:7px 12px;border:1px solid var(--line);border-radius:999px;background:#fff}
ul.tick{padding:0;list-style:none;display:grid;gap:10px}ul.tick li{padding-left:28px;position:relative}ul.tick li::before{content:'';position:absolute;left:4px;top:.55em;width:12px;height:7px;border-left:2.5px solid var(--hi);border-bottom:2.5px solid var(--hi);transform:rotate(-45deg)}
ol.how{padding-left:22px;display:grid;gap:8px}
.cta{margin:46px 0;padding:28px;border-radius:18px;background:var(--ink);color:var(--bone)}.cta h2{margin:0 0 8px;color:#fff}.cta p{margin:0 0 18px;opacity:.85}
.btns{display:flex;flex-wrap:wrap;gap:10px}.btn{display:inline-block;padding:13px 22px;border-radius:999px;font-weight:700;text-decoration:none}.b1{background:var(--hi);color:var(--ink)}.b2{border:1.5px solid rgba(239,235,227,.5);color:var(--bone)}
details{border-bottom:1px solid var(--line);padding:4px 0}summary{cursor:pointer;font-weight:700;padding:14px 0;list-style:none}summary::-webkit-details-marker{display:none}details p{margin:0 0 16px;color:#2b2925}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px;padding:0;list-style:none}.grid a{display:block;padding:14px 16px;border:1px solid var(--line);border-radius:12px;background:#fff;text-decoration:none;font-weight:600}
footer{margin-top:60px;padding:30px 0 90px;border-top:1px solid var(--line);font-size:14px;color:var(--txt)}footer a{text-decoration:none}
.mbar{position:fixed;left:0;right:0;bottom:0;display:none;gap:8px;padding:10px;background:rgba(247,244,238,.96);border-top:1px solid var(--line)}.mbar a{flex:1;text-align:center}
@media(max-width:700px){.mbar{display:flex}header .call{display:none}}`;

const allLinks = () => ({
  services: SERVICES.map((s) => `<li><a href='/${s.slug}/'>${esc(s.name)}</a></li>`).join(''),
  areas: AREAS.map((a) => `<li><a href='/${a.slug}/'>${esc(a.label ?? a.town)}</a></li>`).join(''),
});

function page({ path, title, desc, h1, crumbs, body, schema }) {
  const L = allLinks();
  return `<!doctype html><html lang='en-GB'><head><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'>
${ROBOTS}<title>${esc(title)}</title><meta name='description' content='${esc(desc)}'><link rel='canonical' href='${S}${path}'>
<meta property='og:title' content='${esc(title)}'><meta property='og:description' content='${esc(desc)}'><meta property='og:type' content='website'><meta property='og:url' content='${S}${path}'><meta property='og:image' content='${S}/m/hero.jpg'>
<link rel='icon' href='/rr-mark.png'><link rel='preconnect' href='https://fonts.googleapis.com'><link rel='preconnect' href='https://fonts.gstatic.com' crossorigin>
<link href='https://fonts.googleapis.com/css2?family=Archivo:wght@400;600;700;800&display=swap' rel='stylesheet'><style>${CSS}</style>
<script type='application/ld+json'>${JSON.stringify(schema).replace(/</g, '\\u003c')}</script></head><body>
<header><div class='wrap'><a class='logo' href='/'><img src='/rr-mark.png' alt='' width='152' height='104'>Refresh Revive</a><a class='call' href='tel:${TEL}'>Call ${PHONE}</a></div></header>
<main class='wrap'><nav class='crumbs' aria-label='Breadcrumb'>${crumbs.map((c, i) => (i < crumbs.length - 1 ? `<a href='${c[1]}'>${esc(c[0])}</a> / ` : esc(c[0]))).join('')}</nav>
<h1>${esc(h1)}</h1>${body}
<div class='cta'><h2>Get a free quote</h2><p>Written quote, normally within one working day. No obligation. Send a couple of photos with the form for a faster price.</p><div class='btns'><a class='btn b1' href='/#contact'>Request my free quote</a><a class='btn b2' href='tel:${TEL}'>Call ${PHONE}</a><a class='btn b2' href='${WA}'>WhatsApp</a></div></div>
<h2>Our services</h2><ul class='grid'>${L.services}</ul><h2>Areas we cover</h2><ul class='grid'>${L.areas}</ul></main>
<footer><div class='wrap'>Refresh Revive Exterior Cleaning Ltd · Unit 5, Nelson Mill, Gaskell Street, Bolton BL1 2QE · <a href='tel:${TEL}'>${PHONE}</a> · <a href='mailto:info@refreshrevivecleaning.co.uk'>info@refreshrevivecleaning.co.uk</a><br><a href='/'>Home</a> · <a href='/blog'>Blog</a> · <a href='/#contact'>Contact</a></div></footer>
<div class='mbar'><a class='btn b1' href='/#contact'>Free quote</a><a class='call' href='tel:${TEL}'>Call</a></div>
<script>(function(){var T='${T}',U='${API}/api/seo/t';function b(k){try{var d=JSON.stringify({t:T,k:k,p:location.pathname,r:document.referrer||'',q:location.search||''});navigator.sendBeacon?navigator.sendBeacon(U,new Blob([d],{type:'text/plain'})):fetch(U,{method:'POST',body:d,keepalive:true,mode:'cors'})}catch(e){}}b('view');
document.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('a');if(!a)return;var h=a.getAttribute('href')||'';if(/^tel:/.test(h))b('call');else if(/wa\\.me/.test(h))b('whatsapp');else if(/^mailto:/.test(h))b('email');else if(/#contact/.test(h))b('quote')},true)})();</script>
</body></html>`;
}

const business = { '@type': 'HomeAndConstructionBusiness', '@id': S + '/#business', name: 'Refresh Revive Exterior Cleaning', url: S + '/', telephone: '+447549064190' };
const faqSchema = (faq) => ({ '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) });
const crumbSchema = (items) => ({ '@type': 'BreadcrumbList', itemListElement: items.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c[0], item: S + c[1] })) });
const trustList = `<ul class='trust'>${TRUST.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>`;
const faqHtml = (faq) => faq.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('');

// Same robots rule as the home page (noindex until go-live), so the new pages switch on together.
const ROBOTS = (fs.readFileSync('public/index.html', 'utf8').match(/<meta name='robots'[^>]*>/) || [''])[0];
const written = [];
for (const s of SERVICES) {
  const path = `/${s.slug}/`;
  const crumbs = [['Home', '/'], [s.name, path]];
  const body = `<p class='lead'>${esc(s.intro)}</p>${s.from ? `<div class='price'>From £${s.from}</div>` : ''}${trustList}
<h2>What's included</h2><ul class='tick'>${s.included.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
<h2>How it works</h2><ol class='how'>${s.how.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>
<h2>Where we work</h2><p>We are based at Nelson Mill in Bolton and cover Greater Manchester, Lancashire and Cheshire, including Horwich, Westhoughton, Bromley Cross, Harwood, Bury, Ramsbottom, Wigan, Chorley, Salford, Manchester, Wilmslow, Alderley Edge, Altrincham, Hale and Bowdon.</p>
<h2>Questions</h2>${faqHtml(s.faq)}`;
  const schema = { '@context': 'https://schema.org', '@graph': [business, { '@type': 'Service', name: s.name, serviceType: s.name, provider: { '@id': S + '/#business' }, areaServed: ['Bolton', 'Greater Manchester', 'Lancashire', 'Cheshire'], url: S + path, description: s.desc, ...(s.from ? { offers: { '@type': 'Offer', priceSpecification: { '@type': 'PriceSpecification', minPrice: s.from, priceCurrency: 'GBP' } } } : {}) }, crumbSchema(crumbs), faqSchema(s.faq)] };
  fs.mkdirSync('public' + path, { recursive: true });
  fs.writeFileSync('public' + path + 'index.html', page({ path, title: s.title, desc: s.desc, h1: `${s.name} in Bolton`.replace('Commercial exterior cleaning in Bolton', 'Commercial exterior cleaning'), crumbs, body, schema }));
  written.push([path, s.name]);
}

for (const a of AREAS) {
  const path = `/${a.slug}/`;
  const place = a.label ?? a.town;
  const dist = miles(a.lat, a.lng);
  const crumbs = [['Home', '/'], [`Exterior cleaning in ${place}`, path]];
  const faq = [
    [`Do you cover ${a.town}?`, `Yes. We regularly travel from our base at Nelson Mill in Bolton, about ${dist} miles away, and also cover ${a.near}.`],
    [`How much does exterior cleaning cost in ${place}?`, 'Prices are the same across our area: driveways and patios from £150, gutters and roofline from £135, render soft washing from £320, and roof cleaning with moss removal from £450. You get a free written quote, normally within one working day.'],
    ['Who will do the work?', 'Refresh Revive is run by director Paul Dorning, who is on site for jobs, agrees the method with you before work starts and sends photo and video proof when it is finished.'],
  ];
  const body = `<p class='lead'>Roof cleaning, render soft washing, driveway and patio cleaning, and gutter cleaning in ${esc(a.town)}. We are based in Bolton, about ${dist} miles away, and cover ${esc(a.town)} and nearby ${esc(a.near)}.</p>${trustList}
<h2>Services in ${esc(place)}</h2><ul class='tick'>${SERVICES.map((s) => `<li><a href='/${s.slug}/'>${esc(s.name)}</a>${s.from ? ` from £${s.from}` : ''}</li>`).join('')}</ul>
<h2>Why people in ${esc(place)} use us</h2><ul class='tick'><li>Render is soft washed at low pressure, so the finish isn't damaged</li><li>Roofs are treated after moss removal so moss grows back slower</li><li>Gutters are cleared with a high-reach vacuum and filmed, so you can see every run</li><li>You get photo, video and drone proof of the finished job</li></ul>
<h2>Questions</h2>${faqHtml(faq)}`;
  const schema = { '@context': 'https://schema.org', '@graph': [{ ...business, areaServed: { '@type': 'Place', name: a.town } }, crumbSchema(crumbs), faqSchema(faq)] };
  fs.mkdirSync('public' + path, { recursive: true });
  fs.writeFileSync('public' + path + 'index.html', page({ path, title: `Exterior Cleaning in ${place} | Roof, Render, Driveways | Refresh Revive`, desc: `Roof cleaning, render soft washing, driveway and gutter cleaning in ${a.town}. Based in Bolton, about ${dist} miles away. 5.0 on Google, £5m insured, free written quote.`, h1: `Exterior cleaning in ${place}`, crumbs, body, schema }));
  written.push([path, `Exterior cleaning in ${place}`]);
}

// Footer links on the home page, so Google and visitors can reach the new pages.
let h = fs.readFileSync('public/index.html', 'utf8');
const anchor = "<div class='legal'>";
if (h.split(anchor).length !== 2) throw new Error('post10 anchor: footer legal');
const L = allLinks();
h = h.replace(anchor, () => `<div class='pgl' style='display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:18px;margin:26px 0 8px;font-size:14px'><div><b style='display:block;margin-bottom:6px'>Services</b><ul style='list-style:none;margin:0;padding:0;display:grid;gap:4px'>${L.services}</ul></div><div><b style='display:block;margin-bottom:6px'>Areas we cover</b><ul style='list-style:none;margin:0;padding:0;display:grid;gap:4px'>${L.areas}</ul></div></div>` + anchor);
fs.writeFileSync('public/index.html', h);

// Sitemap and llms.txt.
let sm = fs.readFileSync('public/sitemap.xml', 'utf8');
sm = sm.replace('</urlset>', written.map(([p]) => `<url><loc>${S}${p}</loc><lastmod>2026-12-05</lastmod><changefreq>monthly</changefreq><priority>0.8</priority></url>\n`).join('') + '</urlset>');
fs.writeFileSync('public/sitemap.xml', sm);
fs.appendFileSync('public/llms.txt', '\n## Pages\n\n' + written.map(([p, n]) => `- [${n}](${S}${p})`).join('\n') + '\n');
console.log('post10 wrote ' + written.length + ' pages');
