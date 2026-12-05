import { fullReportPdf, reportLink, weekPeriod, weekStats } from "@/lib/friday-report";
import { renderWeeklyReportPdf, reportPdfName } from "@/lib/report-pdf";
import { loadClient } from "../../data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** The weekly report as a PDF (?view=html shows the same report as a web page). */
export async function GET(req: Request, ctx: { params: Promise<{ token: string }> }) {
  const c = await loadClient((await ctx.params).token);
  if (!c) return new Response("Not found", { status: 404 });
  const now = new Date();
  if (new URL(req.url).searchParams.get("view") === "html") {
    const [{ gatherReport }, { renderReportHtml }] = await Promise.all([import("@/lib/report-data"), import("@/lib/report-html")]);
    return new Response(renderReportHtml(await gatherReport(c, now)), { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
  }
  const pdf = await fullReportPdf(c, now).catch(async (err) => {
    console.error("Full report PDF failed", c.id, err instanceof Error ? err.message : err);
    return renderWeeklyReportPdf(c, await weekStats(c, now), weekPeriod(c, now), { reportUrl: reportLink(c) });
  });
  return new Response(Buffer.from(pdf), { headers: { "content-type": "application/pdf", "content-disposition": `inline; filename="${reportPdfName(c, now.toISOString().slice(0, 10))}"`, "cache-control": "no-store" } });
}
