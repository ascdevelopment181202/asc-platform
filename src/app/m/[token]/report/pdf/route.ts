import { weekPeriod, weekStats, reportLink } from "@/lib/friday-report";
import { renderWeeklyReportPdf, reportPdfName } from "@/lib/report-pdf";
import { loadClient } from "../../data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The weekly report as a PDF, for the last 7 days. */
export async function GET(_req: Request, ctx: { params: Promise<{ token: string }> }) {
  const c = await loadClient((await ctx.params).token);
  if (!c) return new Response("Not found", { status: 404 });
  const now = new Date();
  const pdf = await renderWeeklyReportPdf(c, await weekStats(c, now), weekPeriod(c, now), { reportUrl: reportLink(c) });
  return new Response(Buffer.from(pdf), { headers: { "content-type": "application/pdf", "content-disposition": `inline; filename="${reportPdfName(c, now.toISOString().slice(0, 10))}"`, "cache-control": "no-store" } });
}
