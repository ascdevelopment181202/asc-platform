import { createExternalLead } from "@/lib/enquiries";
import { normaliseLead } from "@/lib/lead-normalise";
import { metaClick } from "@/lib/meta-capi-pure";

export const runtime = "nodejs";

const CORS = { "access-control-allow-origin": "*", "access-control-allow-methods": "POST, OPTIONS", "access-control-allow-headers": "content-type" };

export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}

/**
 * The quote form on client websites we don't host (their own domain). { t: tracking token, name, phone, ... }.
 * Saves the lead in the client's CRM, emails them, and pings their phone.
 */
export async function POST(request: Request) {
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(await request.text());
  } catch {
    return Response.json({ ok: false, error: "Bad request" }, { status: 400, headers: CORS });
  }
  // The token can come in the URL, so a landing page we don't control only needs its webhook address changed.
  const t = new URL(request.url).searchParams.get("t");
  // The ad click (fbc/fbp), IP and browser, so Meta can match this lead and every later CRM stage to the ad.
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip");
  const meta = metaClick(raw, ip, request.headers.get("user-agent"));
  const result = await createExternalLead({ ...normaliseLead({ ...raw, t: raw.t ?? t ?? undefined }), meta });
  return Response.json(result, { status: result.ok ? 200 : 400, headers: CORS });
}
