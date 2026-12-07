// p12: swap the quote form for the multi-step one (q12.html/css/js) and add a WhatsApp button to every page.
import fs from 'fs';
import path from 'path';

const PUB = 'public';
const WA = "<a class='wafab{M}' href='https://wa.me/447549064190?text=" + encodeURIComponent('Hi Paul, I found you on your website and would like a quote.') +
  "' target='_blank' rel='noopener' aria-label='Message Refresh Revive on WhatsApp'><svg viewBox='0 0 24 24' aria-hidden='true'><path d='M12 2.2a9.8 9.8 0 0 0-8.4 14.8L2.2 21.8l4.9-1.3A9.8 9.8 0 1 0 12 2.2zm0 17.8a8 8 0 0 1-4.1-1.1l-.3-.2-2.9.8.8-2.8-.2-.3A8 8 0 1 1 12 20zm4.4-6c-.2-.1-1.4-.7-1.7-.8-.2-.1-.4-.1-.5.1l-.8.9c-.1.2-.3.2-.5.1a6.6 6.6 0 0 1-3.3-2.9c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.5-.4h-.5a.9.9 0 0 0-.7.3 2.8 2.8 0 0 0-.9 2.1 4.9 4.9 0 0 0 1 2.6 11.2 11.2 0 0 0 4.3 3.8c1.6.7 2.2.7 3 .6.5-.1 1.4-.6 1.6-1.1.2-.6.2-1 .1-1.1l-.5-.4z'/></svg><span>WhatsApp us</span></a>";

// 1. The form, on the home page.
let h = fs.readFileSync(path.join(PUB, 'index.html'), 'utf8');
const A = "<form class='q rv d2' id='qform' novalidate>";
if (h.split(A).length !== 2) throw new Error('p12: form start not found once');
const s = h.indexOf(A), e = h.indexOf('</form>', s);
if (e < 0) throw new Error('p12: form end not found');
h = h.slice(0, s) + fs.readFileSync('q12.html', 'utf8').trim() + h.slice(e + 7);
if (h.split('</body>').length !== 2) throw new Error('p12: body end');
h = h.replace('</body>', () => WA.replace('{M}', ' mh') + "\n<script src='/q.js' defer></script>\n</body>");
fs.writeFileSync(path.join(PUB, 'index.html'), h);

// 2. WhatsApp button on every other page.
let n = 0;
(function walk(d) {
  for (const x of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, x.name);
    if (x.isDirectory()) { walk(p); continue; }
    if (!x.name.endsWith('.html') || p === path.join(PUB, 'index.html')) continue;
    let t = fs.readFileSync(p, 'utf8');
    if (t.includes("class='wafab") || t.split('</body>').length !== 2) continue;
    fs.writeFileSync(p, t.replace('</body>', () => WA.replace('{M}', '') + '\n</body>')); n++;
  }
})(PUB);

// 3. Styles and script.
fs.appendFileSync(path.join(PUB, 's.css'), fs.readFileSync('q12.css', 'utf8'));
fs.copyFileSync('q12.js', path.join(PUB, 'q.js'));
console.log('p12 applied, WhatsApp button on ' + (n + 1) + ' pages');
