import { db } from "@/lib/supabase";
import { firstSources, leadEvents, sourceLabel } from "@/lib/crm-desk";
import { toCsv } from "@/lib/crm-desk-pure";
import { stageInfo } from "@/lib/crm";
import type { Contact } from "@/lib/sms";
import { loadClient } from "../../../m/[token]/data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const day = (iso: string, tz: string) => new Date(iso).toLocaleString("en-GB", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });

/** CSV downloads: ?type=leads (with &days=) or ?type=customers. */
export async function GET(req: Request, ctx: { params: Promise<{ token: string }> }) {
  const c = await loadClient((await ctx.params).token);
  if (!c) return new Response("Not found", { status: 404 });
  const url = new URL(req.url);
  const tz = c.timezone || "Europe/London";
  const stamp = new Date().toISOString().slice(0, 10);
  const file = (name: string, body: string) => new Response(body, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="${name}-${stamp}.csv"`, "cache-control": "no-store" } });

  if (url.searchParams.get("type") === "customers") {
    const { data } = await db().from("contacts").select("id, name, phone, email, address, stage, job_value_pence, tags, created_at, last_message_at, opted_out_at").eq("client_id", c.id).order("created_at", { ascending: false }).limit(5000).returns<(Pick<Contact, "id" | "name" | "phone" | "email" | "address" | "stage" | "job_value_pence" | "tags" | "last_message_at" | "opted_out_at"> & { created_at: string })[]>();
    const rows = data ?? [];
    const src = await firstSources(c, rows.map((r) => r.id));
    return file("customers", toCsv(["Name", "Phone", "Email", "Address", "Stage", "Job value (£)", "First came from", "Tags", "Added", "Last activity", "Opted out of texts"], rows.map((r) => [r.name, r.phone, r.email, r.address, stageInfo(r.stage)?.label ?? "", r.job_value_pence != null ? (r.job_value_pence / 100).toFixed(2) : "", sourceLabel(src.get(r.id) ?? "other"), (r.tags ?? []).join("; "), day(r.created_at, tz), r.last_message_at ? day(r.last_message_at, tz) : "", r.opted_out_at ? "Yes" : ""])));
  }
  const days = Math.min(Math.max(Number(url.searchParams.get("days")) || 365, 1), 3650);
  const events = await leadEvents(c, new Date(Date.now() - days * 86400_000).toISOString());
  return file("leads", toCsv(["Date", "Source", "Name", "Phone", "Email", "Details", "Stage", "Job value (£)"], events.map((e) => [day(e.at, tz), sourceLabel(e.source), e.name, e.phone, e.email, e.detail, stageInfo(e.stage)?.label ?? "", e.valuePence != null ? (e.valuePence / 100).toFixed(2) : ""])));
}
