import { db, type Client } from "@/lib/supabase";
import { clientLabel } from "@/lib/clients";

export const dynamic = "force-dynamic";

/** Per-client manifest so "Add to Home Screen" on the CRM opens it like an app. Scope covers the message threads it links to. */
export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[0-9a-f]{32}$/.test(token)) return new Response("Not found", { status: 404 });
  const { data: c } = await db().from("clients").select("business_name, full_name, email").eq("dashboard_token", token).maybeSingle<Pick<Client, "business_name" | "full_name" | "email">>();
  if (!c) return new Response("Not found", { status: 404 });
  return Response.json(
    {
      id: `/crm/${token}`,
      name: `${clientLabel(c)} · CRM`,
      short_name: "CRM",
      start_url: `/crm/${token}`,
      scope: "/",
      display: "standalone",
      background_color: "#f4f5f7",
      theme_color: "#ffffff",
      icons: [
        { src: "/api/app-icon?s=192", sizes: "192x192", type: "image/png" },
        { src: "/api/app-icon?s=512", sizes: "512x512", type: "image/png", purpose: "any maskable" },
      ],
    },
    { headers: { "Content-Type": "application/manifest+json" } },
  );
}
