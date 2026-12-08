import { NextResponse } from "next/server";
import { clientIdForSiteKey, liveEdits } from "@/lib/site-cms";

export const dynamic = "force-dynamic";

/** Read by the client's site build: the published copy changes to apply. */
export async function GET(_: Request, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const clientId = await clientIdForSiteKey(key);
  if (!clientId) return NextResponse.json({ error: "unknown site" }, { status: 404 });
  return NextResponse.json({ edits: await liveEdits(clientId) }, { headers: { "cache-control": "no-store" } });
}
