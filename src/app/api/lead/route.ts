import { createExternalLead, type LeadInput } from "@/lib/enquiries";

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
  let body: LeadInput;
  try {
    body = JSON.parse(await request.text());
  } catch {
    return Response.json({ ok: false, error: "Bad request" }, { status: 400, headers: CORS });
  }
  const result = await createExternalLead(body);
  return Response.json(result, { status: result.ok ? 200 : 400, headers: CORS });
}
