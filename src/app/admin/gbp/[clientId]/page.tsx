import Link from "next/link";
import { notFound } from "next/navigation";
import { seoEnv } from "@/lib/env";
import { dataBlocked } from "@/lib/gbp/dataforseo";
import { band, coverageChange, DEPTH, tallyCompetitors, zoomFor, type PointResult } from "@/lib/gbp/grid";
import { DEFAULT_RADIUS_KM, DEFAULT_SIZE, scanStatus } from "@/lib/gbp/scan";
import { clientGbp, type ScanRow } from "@/lib/gbp/view";
import { btn, btnQuiet, input } from "../../ui";
import { card, Msg, Spark, Stat } from "../../seo/ui";
import { addKeywordsAction, removeKeywordAction, saveGridAction, scanNowAction, suggestKeywordsAction } from "../actions";

export const dynamic = "force-dynamic";
// "Scan now" carries on after the response, inside this limit.
export const maxDuration = 300;

const th = "px-3 py-2 text-left text-xs font-medium text-neutral-500";
const td = "px-3 py-2 text-sm";
const pct = (n: number | null | undefined) => (n === null || n === undefined ? "-" : `${Math.round(n * 100)}%`);
const BAND = { top3: "bg-green-600 text-white", good: "bg-amber-400 text-neutral-900", weak: "bg-orange-500 text-white", none: "bg-red-600 text-white" } as const;

function Grid({ scan }: { scan: ScanRow }) {
  const n = scan.size;
  const zoom = zoomFor(Number(scan.radius_km), n);
  const centre = (n - 1) / 2;
  return (
    <div className="inline-grid gap-1.5 rounded-xl bg-neutral-100 p-3" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
      {[...scan.points].sort((a, b) => a.row - b.row || a.col - b.col).map((p: PointResult) => (
        <a
          key={`${p.row}-${p.col}`}
          href={`https://www.google.com/maps/search/${encodeURIComponent(scan.keyword)}/@${p.lat},${p.lng},${zoom}z`}
          target="_blank"
          rel="noreferrer"
          title={`${p.rank ? `Position ${p.rank}` : `Not in the top ${DEPTH}`}. Top 3 here: ${p.top.slice(0, 3).map((t) => t.name).join(", ") || "none"}`}
          className={`flex h-11 w-11 items-center justify-center rounded-full text-sm font-semibold ${BAND[band(p.rank)]} ${p.row === centre && p.col === centre ? "ring-4 ring-neutral-900/30" : ""}`}
        >
          {p.rank ?? `${DEPTH}+`}
        </a>
      ))}
    </div>
  );
}

export default async function ClientGoogleProfile({ params, searchParams }: { params: Promise<{ clientId: string }>; searchParams: Promise<{ msg?: string; k?: string }> }) {
  if (!seoEnv.on()) notFound();
  const { clientId } = await params;
  const sp = await searchParams;
  const v = await clientGbp(clientId);
  if (!v) notFound();
  const [blocked, status] = await Promise.all([dataBlocked(), scanStatus(clientId)]);
  // A "running" status older than 6 minutes means the scan died with its server: show it as failed.
  // eslint-disable-next-line react-hooks/purity
  const stale = status?.state === "running" && Date.now() - Date.parse(status.at) > 360_000;
  const base = `/admin/gbp/${clientId}`;
  const back = sp.k ? `${base}?k=${encodeURIComponent(sp.k)}` : base;
  const scan = v.latest.find((s) => s.keyword === sp.k) ?? v.latest[0];
  const hist = scan ? v.history.get(scan.keyword) ?? [] : [];
  const prev = hist.length > 1 ? hist[hist.length - 2] : undefined;
  const change = scan ? coverageChange(scan.coverage, prev?.coverage) : null;
  const grid = v.cfg.grid ?? {};
  const client = { cid: grid.cid, placeId: grid.placeId, domain: v.cfg.domain, name: v.cfg.facts?.businessName ?? v.name };
  const beating = scan ? tallyCompetitors(scan.points, client, 5) : [];
  const avgCov = v.latest.length ? v.latest.reduce((n, s) => n + s.coverage, 0) / v.latest.length : null;
  const active = v.keywords.filter((k) => k.active);
  const latestBy = new Map(v.latest.map((s) => [s.keyword, s]));
  const hidden = (extra: Record<string, string> = {}) => (
    <>
      <input type="hidden" name="clientId" value={clientId} />
      <input type="hidden" name="back" value={back} />
      {Object.entries(extra).map(([k, val]) => <input key={k} type="hidden" name={k} value={val} />)}
    </>
  );

  return (
    <div className="space-y-6">
      <Msg msg={sp.msg} />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-neutral-500"><Link href="/admin/gbp" className="hover:underline">Google Profile</Link> /</p>
          <h1 className="text-2xl font-semibold">{v.name}</h1>
          <p className="mt-1 text-sm text-neutral-600">
            {v.profile ? `${v.profile.category ?? "No category"}${v.profile.address ? ` · ${v.profile.address}` : ""}` : "Not scanned yet."}
            {v.snapshotOn && <span className="ml-2 text-xs text-neutral-400">Profile data from {v.snapshotOn}</span>}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href={`/admin/seo/${clientId}`} className={btnQuiet}>SEO page</Link>
          <form action={scanNowAction}>{hidden()}<button className={btn} disabled={!!blocked || !active.length}>Scan now</button></form>
        </div>
      </div>
      {blocked && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{blocked}</p>}
      {status?.state === "running" && !stale && <p className="rounded-lg bg-blue-50 p-3 text-sm text-blue-900">A scan is running (started {new Date(status.at).toLocaleTimeString("en-GB", { timeZone: "Europe/London", hour: "2-digit", minute: "2-digit" })}). Refresh in a minute.</p>}
      {(status?.state === "failed" || stale) && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800">The last scan failed{status ? ` (${new Date(status.at).toLocaleString("en-GB", { timeZone: "Europe/London", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })})` : ""}: {stale ? "it stopped part way through. Press Scan now to try again." : status?.message}</p>}

      <div className="grid gap-3 sm:grid-cols-5">
        <Stat label="Profile health" value={v.health ? `${v.health.score}/100` : "-"} tone={v.health ? (v.health.score >= 80 ? "good" : "bad") : undefined} sub={v.health ? `${v.health.checks.filter((c) => c.fix).length} fixes` : "After the first scan"} />
        <Stat label="Rating" value={v.profile?.rating ? `${v.profile.rating.toFixed(1)}★` : "-"} />
        <Stat label="Reviews" value={v.profile?.reviews ?? "-"} sub={v.reviewsGained !== null ? `+${v.reviewsGained} in about 30 days` : "Gain shows after a month"} tone={v.reviewsGained ? "good" : undefined} />
        <Stat label="Top-3 coverage" value={pct(avgCov)} sub={`Across ${v.latest.length} keyword${v.latest.length === 1 ? "" : "s"}`} />
        <Stat label="Photos" value={v.profile?.photos ?? "-"} />
      </div>

      {v.health && (
        <section className={`${card} p-4`}>
          <h2 className="font-semibold">Profile health</h2>
          <p className="mt-1 text-sm text-neutral-600">Scored against the basics and against the businesses beating {v.name} on the map. Weakest first.</p>
          <ul className="mt-3 divide-y divide-neutral-100">
            {v.health.checks.map((c) => (
              <li key={c.key} className="flex flex-wrap items-start gap-3 py-2.5">
                <span className={`mt-0.5 inline-block h-2.5 w-2.5 shrink-0 rounded-full ${c.score >= 0.99 ? "bg-green-600" : c.score >= 0.5 ? "bg-amber-400" : "bg-red-600"}`} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{c.label} <span className="text-xs font-normal text-neutral-400">{Math.round(c.score * c.weight)}/{c.weight}</span></p>
                  <p className="text-sm text-neutral-600">{c.detail}</p>
                  {c.fix && <p className="mt-0.5 text-sm text-blue-800">Fix: {c.fix}</p>}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className={`${card} p-4`}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-semibold">Maps rank grid</h2>
          {scan && <span className="text-xs text-neutral-500">{scan.size}x{scan.size} points, {Number(scan.radius_km)} km from the centre, scanned {scan.scanned_on}</span>}
        </div>
        {v.latest.length > 1 && (
          <div className="mt-2 flex flex-wrap gap-2 text-sm">
            {v.latest.map((s) => <Link key={s.keyword} href={`${base}?k=${encodeURIComponent(s.keyword)}`} className={`rounded-full px-3 py-1 ${s.keyword === scan?.keyword ? "bg-neutral-900 text-white" : "bg-neutral-100 hover:bg-neutral-200"}`}>{s.keyword} · {pct(s.coverage)}</Link>)}
          </div>
        )}
        {scan ? (
          <div className="mt-4 flex flex-wrap gap-6">
            <div>
              <Grid scan={scan} />
              <p className="mt-2 text-xs text-neutral-500">North is up. The ringed point is the centre. Tap a point to see that search on Google Maps.</p>
              <div className="mt-2 flex flex-wrap gap-3 text-xs text-neutral-600">
                <span><span className="mr-1 inline-block h-2.5 w-2.5 rounded-full bg-green-600" />Top 3</span>
                <span><span className="mr-1 inline-block h-2.5 w-2.5 rounded-full bg-amber-400" />4 to 10</span>
                <span><span className="mr-1 inline-block h-2.5 w-2.5 rounded-full bg-orange-500" />11 to {DEPTH}</span>
                <span><span className="mr-1 inline-block h-2.5 w-2.5 rounded-full bg-red-600" />Not found</span>
              </div>
            </div>
            <div className="min-w-64 flex-1 space-y-3">
              <div className="grid grid-cols-3 gap-2">
                <Stat label="Top 3" value={pct(scan.coverage)} sub={change !== null ? `${change >= 0 ? "+" : ""}${change} pts since ${prev?.scanned_on}` : "First scan"} tone={change === null ? undefined : change >= 0 ? "good" : "bad"} />
                <Stat label="Shows at all" value={pct(scan.found)} />
                <Stat label="Avg position" value={scan.avg_rank ?? "-"} sub="Where it shows" />
              </div>
              {hist.length > 1 && <Spark points={hist.map((h) => ({ week: h.scanned_on, value: Math.round(h.coverage * 100) }))} label="Top-3 coverage, %" />}
              <div>
                <p className="text-sm font-medium">Beating {v.name} on &ldquo;{scan.keyword}&rdquo;</p>
                <ul className="mt-1 space-y-1 text-sm">
                  {beating.map((b) => <li key={b.cid ?? b.name} className="flex justify-between gap-2"><span>{b.name}</span><span className="text-neutral-500">top 3 at {b.top3} of {scan.points.length} points</span></li>)}
                  {!beating.length && <li className="text-neutral-500">No competitors recorded.</li>}
                </ul>
              </div>
              <form action={scanNowAction}>{hidden({ keyword: scan.keyword })}<button className={btnQuiet} disabled={!!blocked}>Rescan this keyword</button></form>
            </div>
          </div>
        ) : (
          <p className="mt-2 text-sm text-neutral-500">{active.length ? "No scan yet. Press Scan now, or wait for Monday's run." : "Add keywords below, then scan."}</p>
        )}
      </section>

      {v.rivals.length > 0 && (
        <section className={`${card} overflow-x-auto`}>
          <div className="p-4 pb-2">
            <h2 className="font-semibold">Competitors</h2>
            <p className="text-sm text-neutral-600">The businesses that beat {v.name} most often across the grid. Review and photo gains are over about 30 days.</p>
          </div>
          <table className="w-full">
            <thead className="border-y border-neutral-200">
              <tr><th className={th}>Business</th><th className={th}>Rating</th><th className={th}>Reviews</th><th className={th}>New reviews</th><th className={th}>Photos</th><th className={th}>Category</th></tr>
            </thead>
            <tbody>
              {v.profile && (
                <tr className="border-b border-neutral-100 bg-blue-50/50">
                  <td className={`${td} font-medium`}>{v.name} (client)</td>
                  <td className={td}>{v.profile.rating?.toFixed(1) ?? "-"}</td>
                  <td className={td}>{v.profile.reviews ?? "-"}</td>
                  <td className={td}>{v.reviewsGained ?? "-"}</td>
                  <td className={td}>{v.profile.photos ?? "-"}</td>
                  <td className={td}>{v.profile.category ?? "-"}</td>
                </tr>
              )}
              {v.rivals.map((r) => (
                <tr key={r.cid} className="border-b border-neutral-100 last:border-0">
                  <td className={td}><a href={`https://maps.google.com/?cid=${r.cid}`} target="_blank" rel="noreferrer" className="hover:underline">{r.name}</a></td>
                  <td className={td}>{r.rating?.toFixed(1) ?? "-"}</td>
                  <td className={td}>{r.reviews ?? "-"}</td>
                  <td className={td}>{r.reviewsGained ?? "-"}</td>
                  <td className={td}>{r.photos ?? "-"}</td>
                  <td className={td}>{r.category ?? "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <section className={`${card} p-4`}>
        <h2 className="font-semibold">Keywords</h2>
        <p className="mt-1 text-sm text-neutral-600">The searches tracked on the grid. Unlimited; each costs roughly ${((grid.size ?? DEFAULT_SIZE) ** 2 * 0.002).toFixed(2)} a scan.</p>
        {active.length > 0 && (
          <table className="mt-3 w-full">
            <thead className="border-b border-neutral-200"><tr><th className={th}>Keyword</th><th className={th}>Top 3</th><th className={th}>Avg position</th><th className={th}>Last scan</th><th className={th} /></tr></thead>
            <tbody>
              {active.map((k) => {
                const s = latestBy.get(k.keyword);
                return (
                  <tr key={k.keyword} className="border-b border-neutral-100 last:border-0">
                    <td className={td}>{s ? <Link href={`${base}?k=${encodeURIComponent(k.keyword)}`} className="hover:underline">{k.keyword}</Link> : k.keyword}</td>
                    <td className={td}>{pct(s?.coverage)}</td>
                    <td className={td}>{s?.avg_rank ?? "-"}</td>
                    <td className={`${td} text-neutral-500`}>{s?.scanned_on ?? "Not yet"}</td>
                    <td className={`${td} text-right`}><form action={removeKeywordAction}>{hidden({ keyword: k.keyword })}<button className="text-xs text-neutral-500 hover:text-red-600 hover:underline">Remove</button></form></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <form action={addKeywordsAction} className="flex flex-1 flex-wrap items-end gap-2">
            {hidden()}
            <textarea name="keywords" rows={2} placeholder="driveways sheffield, block paving, resin driveways" className={`${input} min-w-64 flex-1`} />
            <button className={btn}>Add</button>
          </form>
          <form action={suggestKeywordsAction}>{hidden()}<button className={btnQuiet}>Suggest keywords</button></form>
        </div>
      </section>

      <section className={`${card} p-4`}>
        <h2 className="font-semibold">Grid settings</h2>
        <p className="mt-1 text-sm text-neutral-600">The centre defaults to the business location. Move it to the middle of the area they want work from if that&apos;s somewhere else.</p>
        <form action={saveGridAction} className="mt-3 flex flex-wrap items-end gap-3 text-sm">
          {hidden()}
          <label className="flex flex-col gap-1">Points a side
            <select name="size" defaultValue={String(grid.size ?? DEFAULT_SIZE)} className={input}>{[3, 5, 7, 9].map((s) => <option key={s} value={s}>{s}x{s} ({s * s} points)</option>)}</select>
          </label>
          <label className="flex flex-col gap-1">Radius (km)
            <input name="radiusKm" type="number" step="0.5" min="0.5" max="50" defaultValue={grid.radiusKm ?? DEFAULT_RADIUS_KM} className={`${input} w-28`} />
          </label>
          <label className="flex flex-col gap-1">Centre latitude
            <input name="lat" type="number" step="any" defaultValue={grid.lat ?? v.cfg.lat ?? ""} className={`${input} w-36`} />
          </label>
          <label className="flex flex-col gap-1">Centre longitude
            <input name="lng" type="number" step="any" defaultValue={grid.lng ?? v.cfg.lng ?? ""} className={`${input} w-36`} />
          </label>
          <button className={btn}>Save</button>
        </form>
      </section>
    </div>
  );
}
