import Link from "next/link";
import { notFound } from "next/navigation";
import { seoEnv } from "@/lib/env";
import { dataBlocked, dataSpend, monthlyCapUsd } from "@/lib/gbp/dataforseo";
import { overview } from "@/lib/gbp/view";
import { card, Msg, Stat } from "../seo/ui";

export const dynamic = "force-dynamic";

const th = "px-3 py-2 text-left text-xs font-medium text-neutral-500";
const td = "px-3 py-2 text-sm";
const pct = (n: number | null) => (n === null ? "-" : `${Math.round(n * 100)}%`);
const healthCls = (n: number | null) => (n === null ? "text-neutral-400" : n >= 80 ? "text-green-700" : n >= 60 ? "text-amber-700" : "text-red-600");

export default async function GoogleProfileOverview({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  if (!seoEnv.on()) notFound();
  const sp = await searchParams;
  const [rows, blocked, spend] = await Promise.all([overview(), dataBlocked(), dataSpend()]);
  const scanned = rows.filter((r) => r.coverage !== null);
  const avgCov = scanned.length ? scanned.reduce((n, r) => n + (r.coverage ?? 0), 0) / scanned.length : null;
  const needs = rows.filter((r) => r.health !== null && r.health < 70).length;

  return (
    <div className="space-y-6">
      <Msg msg={sp.msg} />
      <div>
        <h1 className="text-2xl font-semibold">Google Profile</h1>
        <p className="mt-1 text-sm text-neutral-600">Every client&apos;s Google Business Profile: health, Maps rankings across their area, and the competitors beating them. Scans run every Monday morning, and every fix below says exactly what to change.</p>
      </div>
      {blocked && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{blocked}</p>}

      <div className="grid gap-3 sm:grid-cols-4">
        <Stat label="Clients" value={rows.length} sub={`${scanned.length} scanned`} />
        <Stat label="Average map-pack coverage" value={pct(avgCov)} sub="Share of the area where clients show in the top 3" />
        <Stat label="Need attention" value={needs} sub="Health under 70" tone={needs ? "bad" : "good"} />
        <Stat label="Data spend this month" value={`$${spend.toFixed(2)}`} sub={`Cap $${monthlyCapUsd()}`} />
      </div>

      <div className={`${card} overflow-x-auto`}>
        <table className="w-full">
          <thead className="border-b border-neutral-200">
            <tr>
              <th className={th}>Client</th>
              <th className={th}>Health</th>
              <th className={th}>Rating</th>
              <th className={th}>Reviews</th>
              <th className={th}>Top-3 coverage</th>
              <th className={th}>Avg position</th>
              <th className={th}>Keywords</th>
              <th className={th}>Last scan</th>
              <th className={th}>Top fix</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-b border-neutral-100 last:border-0 hover:bg-neutral-50">
                <td className={td}><Link href={`/admin/gbp/${r.id}`} className="font-medium hover:underline">{r.name}</Link></td>
                <td className={`${td} font-semibold ${healthCls(r.health)}`}>{r.health ?? "-"}</td>
                <td className={td}>{r.rating ? `${r.rating.toFixed(1)}★` : "-"}</td>
                <td className={td}>{r.reviews ?? "-"}{r.reviewsGained ? <span className="ml-1 text-xs text-green-700">+{r.reviewsGained}</span> : null}</td>
                <td className={td}>{pct(r.coverage)}</td>
                <td className={td}>{r.avgRank ?? "-"}</td>
                <td className={td}>{r.keywords || <Link href={`/admin/gbp/${r.id}`} className="text-blue-700 underline">Add</Link>}</td>
                <td className={`${td} text-neutral-500`}>{r.lastScan ?? "Never"}</td>
                <td className={`${td} max-w-xs text-neutral-600`}>{r.worst ?? (r.lastScan ? "Nothing urgent" : "Scan to see")}</td>
              </tr>
            ))}
            {!rows.length && (
              <tr><td colSpan={9} className="p-6 text-center text-sm text-neutral-500">No clients set up yet. Set a client up in <Link href="/admin/seo" className="underline">SEO</Link> first (services, towns, location), then add keywords here.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
