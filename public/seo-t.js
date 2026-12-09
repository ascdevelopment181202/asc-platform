/* ASC site tracking: counts page views and the clicks that matter (call, WhatsApp, email, directions, booking, quote, social, form sends).
   No cookies, no personal data. Add data-track="name" to any other link or button to count it too. */
(function () {
  var s = document.currentScript;
  if (!s) return;
  var t = s.getAttribute("data-t");
  if (!t) return;
  var u = new URL(s.src).origin + "/api/seo/t";
  function send(k, label) {
    try {
      var p = location.pathname + (label ? "#" + String(label).replace(/[^a-z0-9_-]/gi, "").slice(0, 40) : "");
      var b = JSON.stringify({ t: t, k: k, p: p, r: document.referrer, q: location.search.slice(0, 200) });
      if (navigator.sendBeacon) navigator.sendBeacon(u, b);
      else fetch(u, { method: "POST", body: b, keepalive: true, mode: "no-cors" });
    } catch (e) {}
  }
  function kindOf(el) {
    if (el.tagName === "BUTTON" && el.form && (el.type || "submit") === "submit") return null; // counted as "form" on submit
    var h = (el.getAttribute("href") || "").trim();
    var text = (el.textContent || "").toLowerCase();
    if (h.indexOf("tel:") === 0) return "call";
    if (h.indexOf("sms:") === 0) return "call";
    if (/wa\.me\/|api\.whatsapp\.com|whatsapp:\/\//i.test(h)) return "whatsapp";
    if (h.indexOf("mailto:") === 0) return "email";
    if (/google\.[a-z.]+\/maps|maps\.app\.goo\.gl|maps\.apple\.com|goo\.gl\/maps/.test(h)) return "directions";
    if (/\/b\/[0-9a-f]{16}|calendly\.com|\bbook(ing)?\b/i.test(h) || /\bbook (now|online|a)\b/.test(text)) return "book";
    if (/facebook\.com|instagram\.com|tiktok\.com|youtube\.com|linkedin\.com/i.test(h)) return "social";
    if (/#(contact|quote|enquir)/i.test(h) || /\b(free )?quote\b/.test(text)) return "quote";
    return null;
  }
  send("view");
  document.addEventListener("click", function (e) {
    var el = e.target && e.target.closest && e.target.closest("[data-track],a,button");
    if (!el) return;
    var named = el.getAttribute("data-track");
    if (named) return send("click", named);
    var k = kindOf(el);
    if (k) send(k);
  }, true);
  // A form already sent to /api/lead is counted there, so don't count it twice.
  document.addEventListener("submit", function (e) { if (e.target && e.target.getAttribute && e.target.getAttribute("data-asc-lead")) return; send("form"); }, true);
})();
