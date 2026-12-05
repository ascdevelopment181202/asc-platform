// Pure: no I/O, so it can be tested.

export type WeekNumbers = {
  enquiries: number;
  missedCalls: number;
  textedBack: number;
  messages: number;
  booked: number;
  reviews: number;
  reviewRequests: number;
  visits: number;
  callTaps: number;
  fromSearch: number;
  fromMaps: number;
  fromAi: number;
  fromSocial: number;
};

export type WeekStats = {
  cur: WeekNumbers;
  prev: WeekNumbers;
  newReviews: { rating: number | null; reviewer_name: string | null; comment: string | null; created_at: string }[];
  leads: { name: string; service: string | null; postcode: string | null; created_at: string }[];
  done: string[];
  rating: number | null;
  reviewCount: number | null;
};

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Every lead we can count: forms, call-backs we saved, texts in, and taps on the phone number. */
export const leadTotal = (w: WeekNumbers) => w.enquiries + w.textedBack + w.messages + w.callTaps;

/** One line for WhatsApp or a text: the numbers that matter, nothing that is zero. */
export function fridayHeadline(s: WeekStats): string {
  const w = s.cur;
  const parts = [
    w.enquiries && plural(w.enquiries, "quote request"),
    w.textedBack && `${plural(w.textedBack, "missed call")} texted back`,
    w.messages && plural(w.messages, "text") + " from customers",
    w.callTaps && plural(w.callTaps, "phone tap") + " on the website",
    w.booked && plural(w.booked, "appointment") + " booked",
    w.reviews && plural(w.reviews, "new review"),
    w.visits && plural(w.visits, "website visitor"),
  ].filter((p): p is string => !!p);
  if (!parts.length) return "A quiet week: no new leads counted. The full report shows what we worked on.";
  return `This week: ${parts.slice(0, 5).join(", ")}.`;
}

/** "up 3 on last week", "down 2", "same as last week", or "" when there is nothing to compare. */
export function change(cur: number, prev: number): string {
  if (!cur && !prev) return "";
  if (cur === prev) return "same as last week";
  return cur > prev ? `up ${cur - prev} on last week` : `down ${prev - cur} on last week`;
}
