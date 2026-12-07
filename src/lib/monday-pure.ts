/** Monday.com: turning a website lead into a board item. No network calls here, so it can be tested. */

export type MondayColumn = { id: string; title: string; type: string };
export type MondayBoard = { id: string; name: string; groups: { id: string; title: string }[]; columns: MondayColumn[] };
export type MondayLead = { name: string; phone?: string | null; email?: string | null; postcode?: string | null; service?: string | null; message?: string | null; photos?: number; page?: string | null; crmUrl?: string | null; date: string };

const has = (c: MondayColumn, re: RegExp) => re.test(c.title);

/** The board's columns this lead can fill, matched by type and title. Unmatched details still go in the item update. */
export function leadColumnValues(columns: MondayColumn[], l: MondayLead): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const used = new Set<string>();
  const take = (pred: (c: MondayColumn) => boolean, value: unknown) => {
    if (value === undefined || value === null || value === "") return;
    const col = columns.find((c) => !used.has(c.id) && pred(c));
    if (!col) return;
    used.add(col.id);
    out[col.id] = value;
  };
  const text = (c: MondayColumn) => c.type === "text" || c.type === "long_text";
  const asText = (c: MondayColumn | undefined, v: string) => (c?.type === "long_text" ? { text: v } : v);
  const find = (pred: (c: MondayColumn) => boolean) => columns.find((c) => !used.has(c.id) && pred(c));

  if (l.phone) take((c) => c.type === "phone", { phone: l.phone, countryShortName: "GB" });
  if (l.phone) take((c) => text(c) && has(c, /phone|mobile|number|tel/i), l.phone);
  if (l.email) take((c) => c.type === "email", { email: l.email, text: l.email });
  if (l.email) take((c) => text(c) && has(c, /e-?mail/i), l.email);
  const pc = find((c) => text(c) && has(c, /post ?code|location|area|address/i));
  if (l.postcode && pc) take((c) => c.id === pc.id, asText(pc, l.postcode));
  const svc = find((c) => (text(c) || c.type === "status" || c.type === "dropdown") && has(c, /service|job|work|type/i));
  if (l.service && svc) take((c) => c.id === svc.id, svc.type === "status" ? { label: l.service.slice(0, 60) } : svc.type === "dropdown" ? { labels: l.service.split(/,\s*/).slice(0, 5) } : asText(svc, l.service));
  const msg = find((c) => text(c) && has(c, /message|notes?|details|description|enquiry|comments?/i));
  if (l.message && msg) take((c) => c.id === msg.id, asText(msg, l.message));
  take((c) => c.type === "status" && has(c, /source|channel|lead ?from|came from/i), { label: "Website" });
  take((c) => text(c) && has(c, /source|channel/i), "Website");
  take((c) => c.type === "date" && has(c, /date|received|created|enquir/i), { date: l.date });
  take((c) => c.type === "link" && has(c, /crm|lead|link/i) && !!l.crmUrl, l.crmUrl ? { url: l.crmUrl, text: "Open in CRM" } : undefined);
  return out;
}

/** The item's title: who and what, so the board reads at a glance. */
export function leadItemName(l: MondayLead) {
  return [l.name || "Website enquiry", l.service, l.postcode].filter(Boolean).join(" · ").slice(0, 250);
}

/** The full enquiry as the item's first update, so nothing is lost whatever columns the board has. */
export function leadUpdateBody(l: MondayLead) {
  const rows: [string, string | null | undefined][] = [["Name", l.name], ["Phone", l.phone], ["Email", l.email], ["Postcode", l.postcode], ["Service", l.service], ["Sent from", l.page]];
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const lines = rows.filter(([, v]) => v).map(([k, v]) => `<b>${k}:</b> ${esc(String(v))}`);
  if (l.message) lines.push(`<b>Message:</b> ${esc(l.message).replace(/\n/g, "<br>")}`);
  if (l.photos) lines.push(`<b>Photos:</b> ${l.photos} attached${l.crmUrl ? ` (<a href="${l.crmUrl}">see them in the CRM</a>)` : ""}`);
  else if (l.crmUrl) lines.push(`<a href="${l.crmUrl}">Open this lead in the CRM</a>`);
  return `<p>New quote request from the website</p><p>${lines.join("<br>")}</p>`;
}
