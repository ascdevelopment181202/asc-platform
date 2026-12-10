/** Pure helpers for turning a Monday board item into an owner alert. */
export type MondayItemCol = { id: string; text: string | null; column: { title: string } };
export type MondayItem = { id: string; name: string; board: { id: string }; group?: { title: string } | null; column_values: MondayItemCol[] };

export const col = (item: MondayItem, re: RegExp) => item.column_values.find((c) => re.test(c.column.title))?.text?.trim() || "";

/** A lead that came from a Facebook/Instagram lead form: Lead source says Meta, or a Meta Lead ID is filled in. */
export const isMetaLead = (item: MondayItem) => /meta|facebook|instagram/i.test(col(item, /lead source|source/i)) || /^\d{6,}$/.test(col(item, /meta lead id/i));

/** The alert: who, what, where, and a link that opens a WhatsApp chat with the customer. */
export function metaLeadPing(item: MondayItem, mondayHost: string) {
  const phone = col(item, /^phone$/i).replace(/[^\d+]/g, "");
  const parts = [col(item, /service/i), col(item, /postcode/i) || col(item, /location/i), phone, col(item, /ad \/ campaign|campaign/i)].filter(Boolean);
  const digits = phone.replace(/^\+/, "").replace(/^0/, "44");
  return {
    title: `New Facebook lead: ${item.name}`.slice(0, 120),
    body: parts.join(" · ") || "Open the board for details",
    url: digits.length >= 10 ? `https://wa.me/${digits}` : `https://${mondayHost}/boards/${item.board.id}/pulses/${item.id}`,
  };
}
