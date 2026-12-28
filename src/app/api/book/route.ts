import { bookingClient, createBooking } from "@/lib/booking";
import { addDays, dayLabel, freeSlots, timeLabel, todayYmd } from "@/lib/crm";
import { localeFor } from "@/lib/phone";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CORS = { "access-control-allow-origin": "*", "access-control-allow-methods": "GET, POST, OPTIONS", "access-control-allow-headers": "content-type", "cache-control": "no-store" };
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: CORS });

export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}

/** Free days and times for the booking step inside a client website's quote form. ?t=booking token */
export async function GET(request: Request) {
  const c = await bookingClient(new URL(request.url).searchParams.get("t") ?? "");
  if (!c) return json({ ok: false, error: "Booking isn't available" }, 404);
  const tz = c.timezone || "Europe/London";
  const locale = localeFor(c.country);
  const today = todayYmd(tz);
  const days = await Promise.all(
    Array.from({ length: Math.min(c.booking_days_ahead || 14, 30) }, (_, i) => addDays(today, i)).map(async (day) => ({
      day,
      label: dayLabel(day, tz, locale),
      times: (await freeSlots(c, day)).map((time) => ({ time, label: timeLabel(time, locale) })),
    })),
  );
  return json({ ok: true, days: days.filter((d) => d.times.length) });
}

/** Books the chosen time. { t, day, time, name, phone, email, address, what }; same rules as the public booking page. */
export async function POST(request: Request) {
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(await request.text());
  } catch {
    return json({ ok: false, error: "Bad request" }, 400);
  }
  if (!raw || typeof raw !== "object") return json({ ok: false, error: "Bad request" }, 400);
  const s = (k: string, max: number) => (typeof raw[k] === "string" ? (raw[k] as string).trim().slice(0, max) : "");
  if (s("company", 50)) return json({ ok: true, when: "" }); // bots fill the hidden field
  const c = await bookingClient(s("t", 40));
  if (!c) return json({ ok: false, error: "Booking isn't available" }, 404);
  const r = await createBooking(c, { day: s("day", 10), time: s("time", 5), name: s("name", 120), phone: s("phone", 40), email: s("email", 200), address: s("address", 300), what: s("what", 3000) });
  return json(r, r.ok ? 200 : r.code === "taken" ? 409 : 400);
}
