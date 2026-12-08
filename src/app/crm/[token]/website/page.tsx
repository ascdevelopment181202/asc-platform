import Link from "next/link";
import { notFound } from "next/navigation";
import { clientLabel } from "@/lib/clients";
import { blockLabel, decode, extractBlocks, limitFor, pageName, type Block } from "@/lib/site-cms-pure";
import { edits, pending, publishStatus, siteSettings, sitePage, sitePages, type EditRow } from "@/lib/site-cms";
import { loadClient } from "../../../m/[token]/data";
import { Card, Flash, Icon, Shell, btn, btnQuiet, when } from "../ui";
import { Field } from "./field";
import { publishCopy, saveCopy } from "./actions";

export const dynamic = "force-dynamic";

type Row = { block: Block; find: string; current: string; changed: boolean };

/** Website copy editor: the client changes their own site text, saves drafts, then publishes. */
export default async function Website({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ page?: string; ok?: string; err?: string }> }) {
  const { token } = await params;
  const c = await loadClient(token);
  if (!c) notFound();
  const sp = await searchParams;
  const tz = c.timezone || "Europe/London";
  const site = await siteSettings(c.id);
  const shell = (body: React.ReactNode, actions?: React.ReactNode) => (
    <Shell token={token} clientId={c.id} business={clientLabel(c)} active="website" title="Website" subtitle="Edit the words on your website" actions={actions}>
      <Flash ok={sp.ok} err={sp.err} />
      {body}
    </Shell>
  );
  if (!site) return shell(<Card><p className="text-sm text-neutral-600">Your website isn&apos;t connected to the editor yet. ASC Development will switch it on for you.</p></Card>);

  const all = await edits(c.id);
  const waiting = pending(all);
  const pub = await publishStatus(c.id);
  let pages: string[] = [];
  let loadErr = "";
  try { pages = await sitePages(site.base); } catch (e) { loadErr = (e as Error).message; }
  const path = sp.page && (pages.includes(sp.page) || sp.page === "/") ? sp.page : "/";

  let rows: Row[] = [];
  try {
    const html = await sitePage(site.base, path);
    const mine = all.filter((e) => e.path === path);
    rows = extractBlocks(html).map((b) => mapBack(b, mine));
  } catch (e) { loadErr ||= (e as Error).message; }
  const pendingPaths = new Set(waiting.map((w) => w.path));
  const hidden = <><input type="hidden" name="token" value={token} /><input type="hidden" name="path" value={path} /></>;

  const status = pub && (
    pub.status === "building" ? <span className="flex items-center gap-2 text-sky-700"><span className="h-2 w-2 animate-pulse rounded-full bg-sky-500" />Publishing now. Refresh in a minute.</span>
    : pub.status === "live" ? <span className="text-emerald-700">Last published {when(pub.requested_at, tz)}</span>
    : pub.status === "failed" || pub.status === "broken" ? <span className="text-red-700">Last publish didn&apos;t go through: {pub.message}</span> : null
  );

  const groups: { section: string; items: { r: Row; i: number }[] }[] = [];
  rows.forEach((r, i) => {
    const s = r.block.kind === "text" ? r.block.section : "How this page shows on Google";
    const g = groups.at(-1);
    if (g && g.section === s) g.items.push({ r, i });
    else groups.push({ section: s, items: [{ r, i }] });
  });

  return shell(
    <div className="grid gap-5 lg:grid-cols-[260px_1fr]">
      <div className="space-y-4">
        <Card>
          <p className="text-sm font-semibold">{waiting.length ? `${waiting.length} change${waiting.length === 1 ? "" : "s"} waiting to go live` : "Everything is live"}</p>
          <p className="mt-1 text-xs text-neutral-500">Saved changes only appear on your website after you press Publish.</p>
          <form action={publishCopy} className="mt-3">{hidden}<button className={`${btn} w-full ${waiting.length ? "" : "opacity-60"}`} disabled={!waiting.length}>Publish to website</button></form>
          {status && <p className="mt-3 text-xs">{status}</p>}
        </Card>
        <Card title="Pages">
          <nav className="-mx-2 max-h-[60vh] space-y-0.5 overflow-y-auto">
            {(pages.length ? pages : ["/"]).map((p) => (
              <Link key={p} href={`/crm/${token}/website?page=${encodeURIComponent(p)}`} className={`flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm ${p === path ? "bg-neutral-900 text-white" : "text-neutral-700 hover:bg-neutral-100"}`}>
                <span className="truncate">{pageName(p)}</span>
                {pendingPaths.has(p) && <span className="ml-auto h-2 w-2 shrink-0 rounded-full bg-amber-400" title="Changes not published yet" />}
              </Link>
            ))}
          </nav>
        </Card>
      </div>

      <div className="min-w-0 space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-base font-semibold">{pageName(path)}</h2>
          <a href={`${site.base}${path}`} target="_blank" rel="noreferrer" className={`${btnQuiet} ml-auto py-1.5 text-xs`}><Icon name="arrow" />View live page</a>
        </div>
        {loadErr && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800">{loadErr}</p>}
        {!!rows.length && (
          <form action={saveCopy} className="space-y-4">
            {hidden}
            <input type="hidden" name="n" value={rows.length} />
            {groups.map((g, gi) => (
              <Card key={gi} title={g.section}>
                <div className="space-y-4">
                  {g.items.map(({ r, i }) => (
                    <div key={i}>
                      <input type="hidden" name={`k${i}`} value={r.block.kind} />
                      <input type="hidden" name={`t${i}`} value={r.block.tag} />
                      <input type="hidden" name={`f${i}`} value={r.find} />
                      <input type="hidden" name={`c${i}`} value={r.current} />
                      <Field name={`v${i}`} label={blockLabel(r.block)} initial={r.current} changed={r.changed} limit={r.block.kind === "text" ? undefined : limitFor(r.block.kind)} rows={Math.min(8, Math.max(1, Math.ceil(r.current.length / 90)))} />
                    </div>
                  ))}
                </div>
              </Card>
            ))}
            <div className="sticky bottom-20 z-10 flex items-center gap-3 rounded-2xl border border-neutral-200 bg-white/95 p-3 shadow-lg backdrop-blur md:bottom-4">
              <p className="text-xs text-neutral-500">Save keeps your changes here. They go live when you press Publish.</p>
              <button className={`${btn} ml-auto`}>Save changes</button>
            </div>
          </form>
        )}
        <p className="text-xs text-neutral-400">Prices, photos, links and page layout are kept safe and can&apos;t be changed here. Ask ASC Development for those.</p>
      </div>
    </div>,
  );
}

/** The live page may already show a published change: show it against the original so later builds still find it. */
function mapBack(b: Block, mine: EditRow[]): Row {
  const e = mine.find((x) => x.kind === b.kind && (x.live ?? x.find) === b.raw) ?? mine.find((x) => x.kind === b.kind && x.find === b.raw);
  if (!e) return { block: b, find: b.raw, current: b.text, changed: false };
  const current = decodeText(e.replace);
  return { block: b, find: e.find, current, changed: e.replace !== (e.live ?? e.find) };
}
const decodeText = (s: string) => decode(s).trim();
