import { db } from "@/lib/supabase";
import { ASSETS_BUCKET } from "@/lib/env";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * The brochure link customers get in their first message. It never expires: each visit redirects to a fresh
 * one-hour signed URL for the PDF in private storage (brochures/<clientId>/<key>.pdf).
 */
export async function GET(_req: Request, { params }: { params: Promise<{ clientId: string; key: string }> }) {
  const { clientId, key } = await params;
  if (!/^[0-9a-f-]{36}$/.test(clientId) || !/^[a-z0-9_]{1,30}$/.test(key)) return new Response("Not found", { status: 404 });
  const { data } = await db().storage.from(ASSETS_BUCKET).createSignedUrl(`brochures/${clientId}/${key}.pdf`, 3600);
  if (!data?.signedUrl) return new Response("This brochure isn't available any more.", { status: 404 });
  return Response.redirect(data.signedUrl, 302);
}
