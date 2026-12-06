import "server-only";
import { db } from "./supabase";
import { ASSETS_BUCKET } from "./env";

export type EnquiryView = {
  id: string;
  created_at: string;
  name: string | null;
  phone: string | null;
  email: string | null;
  postcode: string | null;
  service: string | null;
  message: string | null;
  source_path: string | null;
  /** Signed links to the photos they attached, valid for an hour. */
  photoUrls: string[];
};

type Row = Omit<EnquiryView, "photoUrls"> & { photos: string[] | null };

/** Every website quote request from one customer, newest first, with their photos ready to show. */
export async function contactEnquiries(clientId: string, contact: { id: string; phone: string | null; email: string | null }): Promise<EnquiryView[]> {
  const ors = [`contact_id.eq.${contact.id}`];
  if (contact.phone && /^\+?\d{6,15}$/.test(contact.phone)) ors.push(`phone.eq.${contact.phone}`);
  if (contact.email && /^[^\s,()"]+@[^\s,()"]+$/.test(contact.email)) ors.push(`email.eq.${contact.email}`);
  const { data } = await db()
    .from("enquiries")
    .select("id, created_at, name, phone, email, postcode, service, message, source_path, photos")
    .eq("client_id", clientId)
    .or(ors.join(","))
    .order("created_at", { ascending: false })
    .limit(20)
    .returns<Row[]>();
  const rows = data ?? [];
  const paths = rows.flatMap((r) => r.photos ?? []);
  const signed = new Map<string, string>();
  if (paths.length) {
    const { data: links } = await db().storage.from(ASSETS_BUCKET).createSignedUrls(paths, 3600);
    for (const l of links ?? []) if (l.path && l.signedUrl) signed.set(l.path, l.signedUrl);
  }
  return rows.map(({ photos, ...r }) => ({ ...r, photoUrls: (photos ?? []).map((p) => signed.get(p)).filter((u): u is string => !!u) }));
}
