import { cookies } from "next/headers";
import { connectMetaPages } from "@/lib/meta";
import { clientLabel } from "@/lib/clients";
import { db, type Client } from "@/lib/supabase";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const jar = await cookies();
  const [expected, clientId] = (jar.get("m_state")?.value ?? "").split(".");
  jar.delete("m_state");
  const back = (msg: string) => Response.redirect(`${env.appUrl}/admin/clients/${clientId || ""}?meta=${encodeURIComponent(msg)}`, 302);
  if (url.searchParams.get("error")) return back(`Facebook said: ${url.searchParams.get("error_description") ?? url.searchParams.get("error")}`);
  if (!expected || expected !== url.searchParams.get("state")) return back("That link expired. Try connecting again.");
  const { data: c } = await db().from("clients").select("*").eq("id", clientId).maybeSingle<Client>();
  if (!c) return back("Client not found");
  try {
    const done = await connectMetaPages(c.id, clientLabel(c), url.searchParams.get("code") ?? "");
    return back(`Connected: ${done.join(", ")}`);
  } catch (err) {
    return back(err instanceof Error ? err.message : "Couldn't connect Facebook");
  }
}
