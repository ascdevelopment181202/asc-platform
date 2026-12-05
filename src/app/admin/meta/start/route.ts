import { randomBytes } from "crypto";
import { cookies } from "next/headers";
import { metaLoginUrl } from "@/lib/meta";

export const dynamic = "force-dynamic";

/** Sends you to Facebook to connect a client's Page and Instagram (admin only, via proxy auth). */
export async function GET(request: Request) {
  const client = new URL(request.url).searchParams.get("client") ?? "";
  if (!/^[0-9a-f-]{36}$/.test(client)) return new Response("Missing client", { status: 400 });
  const state = randomBytes(16).toString("hex");
  (await cookies()).set("m_state", `${state}.${client}`, { httpOnly: true, secure: true, sameSite: "lax", path: "/admin/meta", maxAge: 900 });
  return Response.redirect(metaLoginUrl(state), 302);
}
