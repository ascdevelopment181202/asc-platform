"use server";

import { redirect } from "next/navigation";
import { bookingClient, createBooking } from "@/lib/booking";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

/** A customer booking themselves from the public link. */
export async function bookSlot(f: FormData) {
  const token = str(f, "token");
  const c = await bookingClient(token);
  if (!c) throw new Error("Booking isn't available");
  const day = str(f, "day");
  const time = str(f, "time");
  if (str(f, "website")) redirect(`/b/${token}?done=1`); // bots fill the hidden field

  const r = await createBooking(c, { day, time, name: str(f, "name"), phone: str(f, "phone"), email: str(f, "email"), address: str(f, "address"), what: str(f, "what") });
  if (!r.ok) redirect(`/b/${token}?day=${day}${r.code === "taken" ? "" : `&time=${time}`}&err=${encodeURIComponent(r.error)}`);
  redirect(`/b/${token}?done=1&when=${encodeURIComponent(r.when)}`);
}
