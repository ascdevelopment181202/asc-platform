// Pure: turns report data into a print-ready A4 HTML page in the ASC audit style. No I/O.
import type { ReportData, WeekPoint } from "./report-data";
import { change, leadTotal } from "./friday-report-text";
import { grade } from "./report-score";

const esc = (s: unknown) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const n = (v: number) => v.toLocaleString("en-GB");
const C = { ink: "#14212b", muted: "#5b6b76", line: "#d5dcdb", accent: "#0f5e66", soft: "#dcecec", good: "#1f8a4c", warn: "#d08a12", poor: "#d2552c", bad: "#9e2233", paper: "#f3f5f4" };
const SRC = [
  { key: "website", label: "Website form", color: "#0f5e66" },
  { key: "missed_call", label: "Missed call", color: "#d2552c" },
  { key: "text", label: "Text", color: "#5a6fb0" },
  { key: "facebook", label: "Facebook", color: "#2f5bd3" },
  { key: "instagram", label: "Instagram", color: "#c13584" },
  { key: "booking", label: "Online booking", color: "#d08a12" },
] as const;
const wk = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
const delta = (cur: number, prev: number) => {
  const t = change(cur, prev);
  if (!t) return "";
  return `<span class="delta ${cur > prev ? "up" : cur < prev ? "down" : ""}">${cur > prev ? "▲" : cur < prev ? "▼" : "■"} ${esc(t)}</span>`;
};

/** Stacked weekly bars of leads by source. */
function leadChart(weeks: WeekPoint[]): string {
  const W = 680, H = 210, L = 30, B = 26, T = 10;
  const max = Math.max(4, ...weeks.map((w) => w.leads));
  const step = Math.ceil(max / 4);
  const top = step * 4;
  const bw = (W - L - 10) / weeks.length;
  const y = (v: number) => T + (H - T - B) * (1 - v / top);
  let g = "";
  for (let i = 0; i <= 4; i++) g += `<line x1="${L}" x2="${W}" y1="${y(i * step)}" y2="${y(i * step)}" stroke="${C.line}" stroke-width="1"/><text x="${L - 6}" y="${y(i * step) + 4}" text-anchor="end" class="ax">${i * step}</text>`;
  weeks.forEach((w, i) => {
    const x = L + i * bw + bw * 0.18;
    let acc = 0;
    for (const s of SRC) {
      const v = w.bySource[s.key];
      if (!v) continue;
      g += `<rect x="${x.toFixed(1)}" y="${y(acc + v).toFixed(1)}" width="${(bw * 0.64).toFixed(1)}" height="${(y(acc) - y(acc + v)).toFixed(1)}" fill="${s.color}" rx="1.5"/>`;
      acc += v;
    }
    if (w.leads) g += `<text x="${(x + bw * 0.32).toFixed(1)}" y="${(y(w.leads) - 4).toFixed(1)}" text-anchor="middle" class="val">${w.leads}</text>`;
    if (i % 2 === weeks.length % 2 || i === weeks.length - 1) g += `<text x="${(x + bw * 0.32).toFixed(1)}" y="${H - 8}" text-anchor="middle" class="ax">${wk(w.week)}</text>`;
  });
  return `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="Leads per week by source">${g}</svg>`;
}

/** Weekly website visitors with search, Maps and AI lines. */
function trafficChart(weeks: WeekPoint[]): string {
  const W = 680, H = 190, L = 34, B = 26, T = 12;
  const max = Math.max(10, ...weeks.map((w) => w.visits));
  const step = Math.ceil(max / 4 / 5) * 5 || 5;
  const top = step * 4;
  const x = (i: number) => L + ((W - L - 14) / (weeks.length - 1)) * i;
  const y = (v: number) => T + (H - T - B) * (1 - v / top);
  let g = "";
  for (let i = 0; i <= 4; i++) g += `<line x1="${L}" x2="${W}" y1="${y(i * step)}" y2="${y(i * step)}" stroke="${C.line}"/><text x="${L - 6}" y="${y(i * step) + 4}" text-anchor="end" class="ax">${i * step}</text>`;
  const line = (k: keyof WeekPoint, color: string, width: number, area = false) => {
    const pts = weeks.map((w, i) => `${x(i).toFixed(1)},${y(w[k] as number).toFixed(1)}`).join(" ");
    return (area ? `<polygon points="${x(0)},${y(0)} ${pts} ${x(weeks.length - 1)},${y(0)}" fill="${color}" opacity=".10"/>` : "") + `<polyline points="${pts}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round"/>`;
  };
  g += line("visits", C.accent, 2.6, true) + line("fromSearch", "#5a6fb0", 1.6) + line("fromMaps", C.warn, 1.6) + line("fromAi", C.good, 1.6);
  weeks.forEach((w, i) => {
    if (i % 2 === weeks.length % 2 || i === weeks.length - 1) g += `<text x="${x(i)}" y="${H - 8}" text-anchor="middle" class="ax">${wk(w.week)}</text>`;
  });
  return `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="Website visitors per week">${g}</svg>`;
}

/** A half-circle gauge for a 0 to 100 score. */
function gauge(score: number | null, label: string): string {
  const s = score ?? 0;
  const tone = grade(score).tone;
  const col = C[tone];
  const r = 70, cx = 90, cy = 88;
  const a = Math.PI * (1 - s / 100);
  const ex = cx + r * Math.cos(a), ey = cy - r * Math.sin(a);
  return `<svg viewBox="0 0 180 112" class="gauge" role="img" aria-label="${esc(label)} ${s} out of 100">
<path d="M${cx - r},${cy} A${r},${r} 0 0 1 ${cx + r},${cy}" fill="none" stroke="${C.line}" stroke-width="14" stroke-linecap="round"/>
${s > 0 ? `<path d="M${cx - r},${cy} A${r},${r} 0 0 1 ${ex.toFixed(1)},${ey.toFixed(1)}" fill="none" stroke="${col}" stroke-width="14" stroke-linecap="round"/>` : ""}
<text x="${cx}" y="${cy - 8}" text-anchor="middle" class="gnum">${score == null ? "–" : s}</text>
<text x="${cx}" y="${cy + 12}" text-anchor="middle" class="glab">${esc(grade(score).label)}</text></svg>`;
}

function funnel(f: ReportData["funnel"]): string {
  const rows = [
    { label: "Website visitors", v: f.visitors },
    { label: "Got in touch (calls, taps, forms, texts)", v: f.contacts },
    { label: "Leads", v: f.leads },
    { label: "Booked or done", v: f.won },
  ];
  const max = Math.max(1, ...rows.map((r) => r.v));
  return rows
    .map((r, i) => {
      const pct = i && rows[i - 1].v ? Math.round((r.v / rows[i - 1].v) * 100) : null;
      return `<div class="frow"><div class="flab">${esc(r.label)}</div><div class="fbar"><span style="width:${Math.max(2, (r.v / max) * 100)}%;background:${[C.accent, "#2f7f86", "#5aa3a8", C.good][i]}"></span></div><div class="fval num">${n(r.v)}</div><div class="fpct num">${pct == null ? "" : `${pct}%`}</div></div>`;
    })
    .join("");
}

/** Keep Claude's text inside its box: whole sentences up to a character budget. */
function fit(t: string, max: number): string {
  if (t.length <= max) return t;
  const parts = t.match(/[^.!?]+[.!?]+(\s|$)/g) ?? [];
  let out = "";
  for (const p of parts) { if ((out + p).length > max) break; out += p; }
  return out.trim() || t.slice(0, max - 1).replace(/\s+\S*$/, "") + "…";
}

/** "What visitors tapped" row under the traffic chart. */
function clicksRow(c: Record<string, number> | undefined): string {
  if (!c) return "";
  const items: [string, string][] = [["call", "Call"], ["whatsapp", "WhatsApp"], ["quote", "Quote button"], ["form", "Form sent"], ["book", "Booking"], ["directions", "Directions"], ["email", "Email"], ["social", "Social links"]];
  const cells = items.map(([k, label]) => `<div><div class="muted" style="font-size:7.5pt">${label}</div><div class="num" style="font-size:11pt;font-weight:600">${n(c[k] ?? 0)}</div></div>`).join("");
  return `<div style="margin-top:10px;border-top:1px solid ${C.line};padding-top:8px"><div class="muted" style="font-size:8pt;margin-bottom:4px">What visitors tapped, last 28 days</div><div style="display:grid;grid-template-columns:repeat(8,1fr);gap:6px">${cells}</div></div>`;
}

export function renderReportHtml(d: ReportData): string {
  const w = d.stats.cur, p = d.stats.prev;
  const total = leadTotal(w), prevTotal = leadTotal(p);
  const ai = d.ai;
  const g = grade(ai.score);
  const providers = [...new Set(ai.checks.map((c) => c.provider))];
  const questions = [...new Set(ai.checks.map((c) => c.question))];
  const pname = (x: string) => ({ chatgpt: "ChatGPT", gemini: "Google Gemini", perplexity: "Perplexity", claude: "Claude (web)" })[x] ?? x;
  const dx = d.diagnosis;
  const impactTone = (i: string) => (i === "high" ? "bad" : i === "medium" ? "warn" : "good");
  const best = d.reviews.competitorBest;
  const histMax = Math.max(1, ...d.reviews.history.map((h) => h.count ?? 0));

  return `<!DOCTYPE html><html lang="en-GB"><head><meta charset="utf-8"><title>${esc(d.business)} weekly report, ${esc(d.period)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@75..100,500..800&family=IBM+Plex+Sans:wght@400;500;600&family=IBM+Plex+Mono:wght@500;600&display=swap" rel="stylesheet">
<style>
@page{size:A4;margin:0}
*{box-sizing:border-box}html,body{margin:0;background:${C.paper};color:${C.ink};font:10.5pt/1.5 "IBM Plex Sans","Segoe UI",Helvetica,Arial,sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact}
h1,h2,h3{font-family:"Archivo","Arial Narrow",Arial,sans-serif;font-stretch:85%;margin:0;line-height:1.1}
.num,.ax,.val,.gnum{font-family:"IBM Plex Mono",ui-monospace,Menlo,monospace;font-variant-numeric:tabular-nums}
.page{width:210mm;height:297mm;padding:14mm 14mm 18mm;position:relative;page-break-after:always;overflow:hidden}
.page:last-child{page-break-after:auto}
.foot{position:absolute;left:14mm;right:14mm;bottom:8mm;display:flex;justify-content:space-between;font-size:7.5pt;color:${C.muted};border-top:1px solid ${C.line};padding-top:5px}
.cover{background:${C.ink};color:#fff;margin:-14mm -14mm 0;padding:13mm 14mm 11mm}
.cover .rail{display:flex;justify-content:space-between;align-items:center;font-family:"IBM Plex Mono",monospace;font-size:8pt;letter-spacing:.12em;color:#9fb3b8;text-transform:uppercase}
.cover .rail b{color:#fff;font-family:"Archivo",sans-serif;font-stretch:85%;letter-spacing:.06em;font-size:10pt}
.cover h1{font-size:30pt;font-weight:800;margin-top:12mm}
.cover .period{color:#cfdadd;margin-top:4px;font-size:11pt}
.verdict{margin-top:8mm;border-left:3px solid #5fc3c9;padding:2px 0 2px 12px;font-family:"Archivo",sans-serif;font-stretch:90%;font-size:14pt;font-weight:650;color:#fff}
.kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:-1px}
.kpi{background:#fff;border:1px solid ${C.line};border-radius:6px;padding:10px 12px}
.kpi .k{font-size:7.5pt;text-transform:uppercase;letter-spacing:.08em;color:${C.muted}}
.kpi .v{font-family:"Archivo",sans-serif;font-stretch:85%;font-weight:800;font-size:24pt;line-height:1.05;margin-top:3px}
.kpi .s{font-size:8pt;color:${C.muted}}
.delta{font-family:"IBM Plex Mono",monospace;font-size:7.5pt;color:${C.muted}}.delta.up{color:${C.good}}.delta.down{color:${C.poor}}
.sec{margin-top:7mm}
.sh{display:flex;align-items:baseline;gap:10px;border-top:2.5px solid ${C.ink};padding-top:6px;margin-bottom:8px}
.sh .no{font-family:"IBM Plex Mono",monospace;color:${C.accent};font-size:8.5pt;letter-spacing:.06em}
.sh h2{font-size:16pt;font-weight:750}
.sh .sub{margin-left:auto;font-size:8pt;color:${C.muted}}
.sheet{background:#fff;border:1px solid ${C.line};border-radius:6px;padding:12px 14px}
.grid2{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.grid3{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.chart{width:100%;height:auto;display:block}.ax{font-size:8px;fill:${C.muted}}.val{font-size:8.5px;fill:${C.ink};font-weight:600}
.legend{display:flex;flex-wrap:wrap;gap:12px;font-size:8pt;color:${C.muted};margin-top:6px}.legend i{display:inline-block;width:9px;height:9px;border-radius:2px;margin-right:5px;vertical-align:-1px}
table{width:100%;border-collapse:collapse;font-size:9pt}th{text-align:left;font-weight:600;color:${C.muted};font-size:7.5pt;text-transform:uppercase;letter-spacing:.06em;padding:5px 6px;border-bottom:1.5px solid ${C.ink}}td{padding:6px;border-bottom:1px solid ${C.line};vertical-align:top}td.r,th.r{text-align:right}
.pill{display:inline-block;padding:1px 7px;border-radius:999px;font-size:7.5pt;font-weight:600;color:#fff}
.good{background:${C.good}}.warn{background:${C.warn}}.poor{background:${C.poor}}.bad{background:${C.bad}}.muted{color:${C.muted}}
.tick{font-family:"IBM Plex Mono",monospace;font-weight:600}.tick.y{color:${C.good}}.tick.n{color:${C.poor}}
.frow{display:grid;grid-template-columns:150px 1fr 54px 40px;gap:10px;align-items:center;margin:6px 0;font-size:9pt}.fbar{background:#eef2f1;height:16px;border-radius:3px;overflow:hidden}.fbar span{display:block;height:100%}.fval{text-align:right;font-weight:600}.fpct{color:${C.muted};font-size:8pt}
.gauge{width:180px;min-width:180px;height:auto;flex:0 0 180px}.gnum{font-size:30px;font-weight:600;fill:${C.ink}}.glab{font-size:10px;fill:${C.muted};font-family:"IBM Plex Sans",sans-serif;text-transform:uppercase;letter-spacing:.08em}
.chk{display:grid;grid-template-columns:18px 1fr 34px;gap:8px;padding:6px 0;border-bottom:1px solid ${C.line};font-size:9pt}.chk:last-child{border-bottom:0}.chk .w{text-align:right;color:${C.muted};font-family:"IBM Plex Mono",monospace;font-size:8pt}
.bul{margin:0;padding-left:16px}.bul li{margin:3px 0}
.issue{border-left:3px solid ${C.line};padding:4px 0 4px 10px;margin:8px 0}.issue h3{font-size:11pt;font-weight:700}.issue p{margin:2px 0;font-size:9pt}
.quote{font-size:9pt;color:${C.ink};border-left:2px solid ${C.soft};padding-left:8px;margin:6px 0}
.note{font-size:8pt;color:${C.muted};margin-top:6px}
.avoid{break-inside:avoid}
</style></head><body>

<section class="page">
  <div class="cover">
    <div class="rail"><b>ASC DEVELOPMENT</b><span>Weekly performance report</span></div>
    <h1>${esc(d.business)}</h1>
    <div class="period">${esc(d.period)}${d.siteUrl ? ` · ${esc(d.siteUrl.replace(/^https?:\/\//, ""))}` : ""}</div>
    ${dx ? `<div class="verdict">${esc(dx.verdict)}</div>` : ""}
  </div>
  <div class="kpis" style="margin-top:6mm">
    <div class="kpi"><div class="k">Leads this week</div><div class="v">${total}</div><div class="s">${delta(total, prevTotal) || "first week of tracking"}</div></div>
    <div class="kpi"><div class="k">AI visibility score</div><div class="v">${ai.score ?? "–"}<span style="font-size:11pt;color:${C.muted}">/100</span></div><div class="s"><span class="pill ${g.tone}">${esc(g.label)}</span></div></div>
    <div class="kpi"><div class="k">Google reviews</div><div class="v">${d.reviews.count ?? "–"}</div><div class="s">${d.reviews.rating ? `${d.reviews.rating} stars · ` : ""}${w.reviews} new this week</div></div>
    <div class="kpi"><div class="k">Website visitors</div><div class="v">${n(w.visits)}</div><div class="s">${delta(w.visits, p.visits) || "this week"}</div></div>
  </div>
  ${dx ? `<div class="sec"><div class="sh"><span class="no">SUMMARY</span><h2>How the week went</h2></div><div class="sheet"><p style="margin:0 0 8px">${esc(fit(dx.summary, 380))}</p>
  <div class="grid2"><div><b style="color:${C.good}">What went well</b><ul class="bul">${dx.wins.slice(0, 3).map((x) => `<li>${esc(fit(x, 110))}</li>`).join("")}</ul></div><div><b style="color:${C.poor}">What's holding it back</b><ul class="bul">${dx.issues.slice(0, 3).map((x) => `<li>${esc(fit(x.title, 70))}</li>`).join("")}</ul></div></div></div></div>` : ""}
  <div class="sec avoid"><div class="sh"><span class="no">01</span><h2>Leads</h2><span class="sub">Last 12 weeks, by source</span></div>
    <div class="sheet">${leadChart(d.weeks)}<div class="legend">${SRC.map((s) => `<span><i style="background:${s.color}"></i>${s.label}</span>`).join("")}</div></div>
  </div>
  <div class="foot"><span>Prepared by ASC Development for ${esc(d.business)} · ascdev.tech</span><span>Page 1</span></div>
</section>

<section class="page">
  <div class="sec" style="margin-top:0"><div class="sh"><span class="no">01</span><h2>Leads this week</h2><span class="sub">Compared with the week before</span></div>
    <div class="grid2">
      <div class="sheet"><table><thead><tr><th>Source</th><th class="r">This week</th><th class="r">Last week</th></tr></thead><tbody>
        ${[["Quote requests from the website", w.enquiries, p.enquiries], ["Missed calls texted back", w.textedBack, p.textedBack], ["Texts from customers", w.messages, p.messages], ["Taps on the phone number", w.callTaps, p.callTaps], ["Appointments booked", w.booked, p.booked], ["Missed calls in total", w.missedCalls, p.missedCalls]].map(([l, a, b]) => `<tr><td>${l}</td><td class="r num"><b>${a}</b></td><td class="r num muted">${b}</td></tr>`).join("")}
      </tbody></table></div>
      <div class="sheet"><b>Quote requests</b>${d.stats.leads.length ? `<table style="margin-top:4px"><tbody>${d.stats.leads.slice(0, 8).map((l) => `<tr><td><b>${esc(l.name)}</b><div class="muted" style="font-size:8pt">${esc([l.service, l.postcode].filter(Boolean).join(" · ") || "Quote request")}</div></td><td class="r muted num" style="font-size:8pt">${new Date(l.created_at).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "Europe/London" })}</td></tr>`).join("")}</tbody></table>` : `<p class="muted">No website quote requests this week.</p>`}</div>
    </div>
  </div>
  <div class="sec avoid"><div class="sh"><span class="no">02</span><h2>From visitor to booked job</h2><span class="sub">Last 28 days</span></div>
    <div class="sheet">${funnel(d.funnel)}<p class="note">Each percentage is the share of the step above. "Booked or done" counts customers moved to Booked, Job done or Paid in the CRM in the last 28 days.</p></div>
  </div>
  <div class="sec avoid"><div class="sh"><span class="no">03</span><h2>Website traffic</h2><span class="sub">Visitors per week</span></div>
    <div class="sheet">${trafficChart(d.weeks)}<div class="legend"><span><i style="background:${C.accent}"></i>All visitors</span><span><i style="background:#5a6fb0"></i>Google search</span><span><i style="background:${C.warn}"></i>Google Maps</span><span><i style="background:${C.good}"></i>AI tools (ChatGPT and others)</span></div>
    <div class="grid3" style="margin-top:10px">
      <div><div class="muted" style="font-size:8pt">Google search</div><div class="num" style="font-size:14pt;font-weight:600">${n(w.fromSearch)}</div></div>
      <div><div class="muted" style="font-size:8pt">Google Maps</div><div class="num" style="font-size:14pt;font-weight:600">${n(w.fromMaps)}</div></div>
      <div><div class="muted" style="font-size:8pt">AI tools</div><div class="num" style="font-size:14pt;font-weight:600">${n(w.fromAi)}</div></div>
    </div>${clicksRow(d.clicks28)}</div>
  </div>
  <div class="foot"><span>Prepared by ASC Development for ${esc(d.business)} · ascdev.tech</span><span>Page 2</span></div>
</section>

<section class="page">
  <div class="sec" style="margin-top:0"><div class="sh"><span class="no">04</span><h2>AI visibility</h2><span class="sub">ChatGPT, Google's AI answers and other assistants</span></div>
    <div class="grid2">
      <div class="sheet" style="display:flex;gap:14px;align-items:center">${gauge(ai.score, "AI visibility")}<div style="font-size:9pt">
        <p style="margin:0 0 6px"><b>How it's worked out.</b> ${ai.measured ? `60% is how often AI tools named ${esc(d.business)} when asked who to use (<b>${ai.measured.named} of ${ai.measured.asked}</b> answers), 40% is how ready the site is for AI search (<b>${ai.readinessScore}/100</b>).` : `No AI answers have been checked yet, so this is the site's AI readiness on its own (<b>${ai.readinessScore}/100</b>).`}</p>
        <p class="muted" style="margin:0">${ai.checkedOn ? `AI answers checked ${new Date(`${ai.checkedOn}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long" })}.` : ""}</p></div></div>
      <div class="sheet"><b>Readiness checks</b>${ai.readiness.map((r) => `<div class="chk"><span class="tick ${r.ok ? "y" : "n"}">${r.ok ? "✓" : "✕"}</span><span><b>${esc(r.label)}</b><br><span class="muted" style="font-size:8pt">${esc(r.detail)}</span></span><span class="w">${r.weight}</span></div>`).join("")}</div>
    </div>
    ${questions.length ? `<div class="sheet" style="margin-top:10px"><b>What AI tools said when asked</b><table style="margin-top:4px"><thead><tr><th>Question a customer would ask</th>${providers.map((x) => `<th class="r">${esc(pname(x))}</th>`).join("")}</tr></thead><tbody>${questions.map((q) => `<tr><td>${esc(q)}</td>${providers.map((pv) => { const c = ai.checks.find((x) => x.question === q && x.provider === pv); return `<td class="r">${c ? (c.named ? `<span class="tick y">✓ Named</span>` : `<span class="tick n">✕ Not named</span>`) : "–"}</td>`; }).join("")}</tr>`).join("")}</tbody></table>
    ${ai.topSources.length ? `<p class="note"><b>Where the AI got its answers:</b> ${ai.topSources.map((s) => `${esc(s.host)} (${s.count})`).join(", ")}. Being listed and reviewed on these sites is how a business gets named.</p>` : ""}</div>` : ""}
  </div>
  <div class="foot"><span>Prepared by ASC Development for ${esc(d.business)} · ascdev.tech</span><span>Page 3</span></div>
</section>

<section class="page">
  <div class="sec avoid" style="margin-top:0"><div class="sh"><span class="no">05</span><h2>Google Maps rankings</h2><span class="sub">Where you show for the searches that bring work</span></div>
    ${d.maps.length ? `<div class="sheet"><table><thead><tr><th>Search</th><th class="r">Your position</th><th>Top of the map</th></tr></thead><tbody>${d.maps.slice(0, 5).map((m) => `<tr><td><b>${esc(m.query)}</b></td><td class="r">${m.clientRank ? `<span class="pill ${m.clientRank <= 3 ? "good" : m.clientRank <= 6 ? "warn" : "poor"}">#${m.clientRank}</span>` : `<span class="pill bad">Not top 10</span>`}</td><td style="font-size:8.5pt">${m.top.slice(0, 3).map((t, i) => `${i + 1}. ${esc(t.name)}${t.isClient ? " (you)" : ""} <span class="muted">${t.reviews ?? 0} reviews${t.rating ? `, ${t.rating}★` : ""}</span>`).join("<br>")}</td></tr>`).join("")}</tbody></table><p class="note">The top 3 on the map get most of the calls. Review count, rating, profile activity and distance decide the order.</p></div>` : `<div class="sheet muted">Map positions are being checked for the first time and will appear next week.</div>`}
  </div>
  <div class="sec avoid"><div class="sh"><span class="no">06</span><h2>Google reviews</h2><span class="sub">The biggest single lever on Maps and AI answers</span></div>
    <div class="grid2">
      <div class="sheet"><div class="grid3">
        <div><div class="muted" style="font-size:8pt">Total</div><div class="num" style="font-size:18pt;font-weight:600">${d.reviews.count ?? "–"}</div></div>
        <div><div class="muted" style="font-size:8pt">Rating</div><div class="num" style="font-size:18pt;font-weight:600">${d.reviews.rating ?? "–"}</div></div>
        <div><div class="muted" style="font-size:8pt">New this week</div><div class="num" style="font-size:18pt;font-weight:600">${w.reviews}</div></div></div>
        ${best && d.reviews.count != null ? `<div style="margin-top:10px;font-size:8.5pt"><div class="frow" style="grid-template-columns:110px 1fr 40px"><span>You</span><div class="fbar"><span style="width:${Math.min(100, (d.reviews.count / Math.max(best.reviews, d.reviews.count)) * 100)}%;background:${C.accent}"></span></div><span class="num r">${d.reviews.count}</span></div><div class="frow" style="grid-template-columns:110px 1fr 40px"><span>${esc(best.name.slice(0, 20))}</span><div class="fbar"><span style="width:${Math.min(100, (best.reviews / Math.max(best.reviews, d.reviews.count)) * 100)}%;background:#9aa8b0"></span></div><span class="num r">${best.reviews}</span></div><p class="note">${best.reviews > d.reviews.count ? `${best.reviews - d.reviews.count} reviews behind the most-reviewed competitor on the map.` : "Ahead of every competitor we track on the map."}</p></div>` : ""}
        ${d.reviews.history.length > 1 ? `<svg viewBox="0 0 300 60" class="chart" style="margin-top:6px"><polyline points="${d.reviews.history.map((h, i) => `${(i / (d.reviews.history.length - 1)) * 300},${58 - ((h.count ?? 0) / histMax) * 54}`).join(" ")}" fill="none" stroke="${C.accent}" stroke-width="2"/></svg>` : ""}
        <p class="note">Review requests sent to customers this week: <b>${w.reviewRequests}</b>.</p></div>
      <div class="sheet"><b>Newest reviews</b>${d.stats.newReviews.length ? d.stats.newReviews.slice(0, 4).map((r) => `<div class="quote"><b>${esc(r.reviewer_name ?? "A customer")}</b>${r.rating ? ` · ${r.rating}★` : ""}${r.comment ? `<br>${esc(r.comment.slice(0, 220))}${r.comment.length > 220 ? "…" : ""}` : ""}</div>`).join("") : `<p class="muted">No new reviews this week.</p>`}</div>
    </div>
  </div>
  <div class="foot"><span>Prepared by ASC Development for ${esc(d.business)} · ascdev.tech</span><span>Page 4</span></div>
</section>

<section class="page">
  ${dx ? `<div class="sec" style="margin-top:0"><div class="sh"><span class="no">07</span><h2>Diagnosis</h2><span class="sub">What's holding results back, and the fix</span></div>
    <div class="sheet">${dx.issues.slice(0, 4).map((i) => `<div class="issue avoid" style="border-left-color:${C[impactTone(i.impact) as "good"]}"><h3>${esc(i.title)} <span class="pill ${impactTone(i.impact)}">${esc(i.impact)} impact</span></h3><p><b>Why:</b> ${esc(fit(i.cause, 230))}</p><p><b>Fix:</b> ${esc(fit(i.fix, 200))}</p></div>`).join("")}</div></div>
  <div class="sec avoid"><div class="sh"><span class="no">08</span><h2>Next week</h2></div><div class="sheet"><ol class="bul">${dx.next.map((x) => `<li>${esc(x)}</li>`).join("")}</ol></div></div>` : ""}
  <div class="sec avoid"><div class="sh"><span class="no">${dx ? "09" : "07"}</span><h2>Work done this week</h2></div><div class="sheet">
    ${d.done.length ? `<ul class="bul">${d.done.slice(0, 12).map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : `<p class="muted">Nothing logged automatically this week. We'll go through it on the Monday call.</p>`}
    ${d.blogPosts.length ? `<p class="note"><b>Blog posts live in the last 28 days:</b> ${d.blogPosts.map((b) => esc(b.title)).join(" · ")}</p>` : ""}
  </div></div>
  <p class="note" style="margin-top:6mm">Live version with the latest numbers: ${esc(d.reportUrl)} · Questions: reply to the email or call Ayush on 07784 071383.</p>
  <div class="foot"><span>Prepared by ASC Development for ${esc(d.business)} · ascdev.tech</span><span>Page 5</span></div>
</section>
</body></html>`;
}
