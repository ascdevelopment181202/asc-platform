import { after } from "next/server";
import { db, type Client } from "@/lib/supabase";
import { clientLabel } from "@/lib/clients";
import { freeSlots, setStage, whenLabel, zonedToUtc } from "@/lib/crm";
import { messageCustomer, validEmail } from "@/lib/customer-email";
import { isTextable, normalizePhone } from "@/lib/phone";
import { notifyClient } from "@/lib/push";
import { bumpConversation, countryOf, upsertContact } from "@/lib/sms";
import { firstThatFits } from "@/lib/sms-text";

export type BookingInput = { day: string; time: string; name: string; phone: string; email?: string; address?: string; what?: string };
export type BookingResult = { ok: true; when: string } | { ok: false; code: "phone" | "name" | "taken"; error: string };

/** The client behind a public booking link, or null when the link is wrong or booking is off. */
export async function bookingClient(token: string): Promise<Client | null> {
  if (!/^[0-9a-f]{16}$/.test(token)) return null;
  const { data } = await db().from("clients").select("*").eq("booking_token", token).maybeSingle<Client>();
  return data?.booking_enabled ? data : null;
}

/** Books a customer in: shared by the public booking page and the quote form on client websites. */
export async function createBooking(c: Client, input: BookingInput): Promise<BookingResult> {
  const { day, time, name } = input;
  const country = countryOf(c);
  const phone = normalizePhone(input.phone, country);
  if (!phone || !isTextable(phone, country)) return { ok: false, code: "phone", error: country === "US" ? "Enter a valid cell number." : "Enter a valid mobile number." };
  if (!name) return { ok: false, code: "name", error: "Enter your name." };

  // Check the slot is still free right before saving.
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !(await freeSlots(c, day)).includes(time)) return { ok: false, code: "taken", error: "Sorry, that time was just taken. Please pick another." };

  const contact = await upsertContact(c.id, phone, name);
  const address = input.address ?? "";
  const what = input.what ?? "";
  if (address && !contact.address) await db().from("contacts").update({ address }).eq("id", contact.id);
  const email = (input.email ?? "").slice(0, 200);
  if (validEmail(email) && !contact.email) {
    await db().from("contacts").update({ email }).eq("id", contact.id);
    contact.email = email;
  }
  const starts = zonedToUtc(day, time, c.timezone || "Europe/London");
  const ends = new Date(starts.getTime() + (c.booking_slot_minutes || 60) * 60_000);
  await db().from("appointments").insert({
    client_id: c.id,
    contact_id: contact.id,
    title: (what ? what.split("\n")[0] : `Booking: ${name}`).slice(0, 120),
    starts_at: starts.toISOString(),
    ends_at: ends.toISOString(),
    address: address || null,
    notes: what || null,
    source: "booking",
  });
  await setStage(contact, "booked");
  const when = whenLabel(c, starts.toISOString());
  await bumpConversation(contact.id, `Booked online for ${when}`, "inbound", true);

  after(async () => {
    await notifyClient(c.id, { title: `New booking: ${name}`, body: `${when}${what ? ` · ${what.slice(0, 80)}` : ""}`, url: `/m/${c.dashboard_token}/c/${contact.id}`, tag: contact.id });
    await messageCustomer({
      client: c,
      contact,
      text: firstThatFits([`Hi ${name.split(/\s+/)[0]}, you're booked in with ${clientLabel(c)} on ${when}. Reply to this text if you need to change it.`, `You're booked with ${clientLabel(c)}: ${when}. Reply to change it.`]),
      email: { subject: `You're booked in with ${clientLabel(c)}`, paragraphs: [`Hi ${name.split(/\s+/)[0]},`, `Thanks for booking. You're booked in for ${when}.`, "Just reply to this email if you need to change anything."] },
    });
  });
  return { ok: true, when };
}
