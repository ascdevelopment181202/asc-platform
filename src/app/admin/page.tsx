import Link from "next/link";
import { today, type ClientRow, type TodayItem } from "@/lib/admin-today";
import { approve, dismiss, done, writeNow } from "./seo/actions";
import { completeTask } from "./actions";
import { draftReviewReply, postReviewReply, skipReview } from "./today-actions";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const gbp = (n: number) => `£${Math.round(n).toLocaleString("en-GB")}`;
const dayName = () => new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/London" });

const go = "inline-flex items-center rounded-md bg-go px-3 py-1.5 text-sm font-medium text-white hover:bg-[#17573a] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-go";
const quiet = "inline-flex items-center rounded-md px-2.5 py-1.5 text-sm text-muted hover:bg-ground hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-go";

function headline(items: TodayItem[], value: number) {
  if (!items.length) return "Nothing needs you today. Everything else is running in the background.";
  const n = items.length;
  const worth = value >= 50 ? ` Clearing them is worth about ${gbp(value)} a month in new work.` : "";
  return `${n} thing${n === 1 ? " needs" : "s need"} you.${worth}`;
}

export default async function Today({ searchParams }: { searchParams: Promise<{ msg?: string; google?: string }> }) {
  const { msg, google } = await searchParams;
  const t = await today();
  const flash = msg ?? google;
  return (
    <div className="space-y-12">
      <section className="max-w-3xl">
        <p className="text-sm text-muted">{dayName()}</p>
        <h1 className="mt-2 text-[2rem] font-semibold leading-[1.15] tracking-tight text-balance sm:text-[2.5rem]">{headline(t.items, t.value)}</h1>
        {flash && <p role="status" className="mt-4 border-l-2 border-go pl-3 text-sm">{flash}</p>}
      </section>

      {t.problems.length > 0 && (
        <section aria-label="Stopped" className="space-y-2">
          {t.problems.map((p, i) => (
            <div key={i} className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-stop-soft px-4 py-3 text-sm text-stop">
              <span>{p.text}</span>
              {p.href && <a href={p.href} className="font-medium underline underline-offset-2">{p.action ?? "Fix"}</a>}
            </div>
          ))}
        </section>
      )}

      {t.items.length > 0 && (
        <section id="queue" aria-label="Needs you">
          <ol className="divide-y divide-rule overflow-hidden rounded-lg border border-rule bg-white">
            {t.items.map((i) => (
              <li key={`${i.kind}-${i.id}`}>
                {i.kind === "seo" ? <SeoRow i={i} /> : i.kind === "review" ? <ReviewRow i={i} /> : <TaskRow i={i} />}
              </li>
            ))}
          </ol>
        </section>
      )}

      <section aria-labelledby="clients">
        <div className="flex items-baseline justify-between">
          <h2 id="clients" className="text-lg font-semibold tracking-tight">Clients</h2>
          <Link href="/admin/clients" className="text-sm text-muted hover:text-ink">All clients and onboarding</Link>
        </div>
        <ClientBoard rows={t.rows} />
      </section>

      <Background linked={t.linkLast} account={t.account?.email ?? null} />
    </div>
  );
}

function Row({ client, children, aside }: { client: string | null; children: React.ReactNode; aside: React.ReactNode }) {
  return (
    <div className="grid gap-x-6 gap-y-3 px-5 py-4 sm:grid-cols-[9rem_1fr_auto]">
      <p className="truncate pt-0.5 text-sm text-muted">{client ?? "ASC"}</p>
      <div className="min-w-0">{children}</div>
      <div className="flex flex-wrap items-start gap-1 sm:justify-end">{aside}</div>
    </div>
  );
}

function Hidden({ id, field = "id" }: { id: string; field?: string }) {
  return (
    <>
      <input type="hidden" name={field} value={id} />
      <input type="hidden" name="back" value="/admin#queue" />
    </>
  );
}

function SeoRow({ i }: { i: Extract<TodayItem, { kind: "seo" }> }) {
  const label = i.state === "write" ? "Write it" : i.state === "manual" ? "Mark done" : i.state === "failed" ? "Try again" : "Approve";
  const action = i.state === "write" ? writeNow : i.state === "manual" ? done : approve;
  return (
    <Row
      client={i.client}
      aside={
        <>
          <form action={action}><Hidden id={i.id} /><button className={go}>{label}</button></form>
          <Link href={`/admin/seo/${i.clientId}#a-${i.id}`} className={quiet}>See it</Link>
          <form action={dismiss}><Hidden id={i.id} /><button className={quiet}>Skip</button></form>
        </>
      }
    >
      <p className="font-medium leading-snug">{i.title}</p>
      {i.why && <p className="mt-1 line-clamp-2 text-sm text-muted">{i.why}</p>}
      <p className="mt-2 text-sm">
        {i.value >= 50 && <span className="text-go">About {gbp(i.value)} a month</span>}
        {i.value >= 50 && (i.state !== "ready" || i.minutes) ? <span className="text-muted">, </span> : null}
        {i.state === "write" && <span className="text-muted">Claude writes it first, then you approve</span>}
        {i.state === "manual" && <span className="text-muted">A {i.minutes ?? 5}-minute job by hand, steps inside</span>}
        {i.state === "failed" && <span className="text-stop">Last attempt failed, see it for why</span>}
      </p>
    </Row>
  );
}

function Stars({ n }: { n: number | null }) {
  if (!n) return null;
  return <span aria-label={`${n} out of 5 stars`} className={n <= 3 ? "text-stop" : "text-look"}>{"★".repeat(n)}<span className="text-rule">{"★".repeat(5 - n)}</span></span>;
}

function ReviewRow({ i }: { i: Extract<TodayItem, { kind: "review" }> }) {
  return (
    <Row client={i.client} aside={<form action={skipReview}><Hidden id={i.id} /><button className={quiet}>Skip</button></form>}>
      <p className="font-medium leading-snug">
        Reply to {i.reviewer}&rsquo;s review <Stars n={i.rating} />
      </p>
      {i.comment ? <blockquote className="mt-1 line-clamp-3 text-sm text-muted">&ldquo;{i.comment}&rdquo;</blockquote> : <p className="mt-1 text-sm text-muted">A rating with no text.</p>}
      {i.draft ? (
        <form action={postReviewReply} className="mt-3 space-y-2">
          <input type="hidden" name="id" value={i.id} />
          <label className="sr-only" htmlFor={`r-${i.id}`}>Reply</label>
          <textarea id={`r-${i.id}`} name="reply" defaultValue={i.draft} rows={3} className="w-full max-w-2xl rounded-md border border-rule bg-white px-3 py-2 text-sm focus:border-go focus:outline-none" />
          <button className={go}>Post reply on Google</button>
        </form>
      ) : (
        <form action={draftReviewReply} className="mt-3"><input type="hidden" name="id" value={i.id} /><button className={go}>Write a reply</button></form>
      )}
    </Row>
  );
}

function TaskRow({ i }: { i: Extract<TodayItem, { kind: "task" }> }) {
  const late = i.alert;
  return (
    <Row client={i.client} aside={<form action={completeTask}><input type="hidden" name="taskId" value={i.id} /><button className={go}>Done</button></form>}>
      <p className="font-medium leading-snug">{i.title}</p>
      {i.due && <p className={`mt-1 text-sm ${late ? "text-stop" : "text-muted"}`}>{late ? "Overdue since " : "Due "}{new Date(i.due).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Europe/London" })}</p>}
    </Row>
  );
}

const DOT: Record<ClientRow["health"], string> = { good: "bg-go", watch: "bg-look", act: "bg-stop" };

function Change({ m }: { m: { now: number; before: number } | null }) {
  if (!m) return <span className="text-muted">-</span>;
  const diff = m.now - m.before;
  const pct = m.before ? Math.round((diff / m.before) * 100) : null;
  return (
    <span>
      {m.now}
      {pct !== null && Math.abs(pct) >= 5 && <span className={`ml-1.5 text-xs ${diff > 0 ? "text-go" : "text-stop"}`}>{diff > 0 ? "up" : "down"} {Math.abs(pct)}%</span>}
    </span>
  );
}

function ClientBoard({ rows }: { rows: ClientRow[] }) {
  if (!rows.length) return <p className="mt-3 text-sm text-muted">No live clients yet.</p>;
  return (
    <div className="mt-3 overflow-x-auto rounded-lg border border-rule bg-white">
      <table className="w-full min-w-[640px] text-sm tabular-nums">
        <thead className="text-left text-muted">
          <tr className="border-b border-rule">
            <th className="px-5 py-2.5 font-normal">Client</th>
            <th className="px-3 py-2.5 font-normal">Clicks from Google, 4 weeks</th>
            <th className="px-3 py-2.5 font-normal">Calls from profile, 4 weeks</th>
            <th className="px-3 py-2.5 font-normal">Reviews</th>
            <th className="px-5 py-2.5 text-right font-normal">Waiting on you</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-rule">
          {rows.map((r) => (
            <tr key={r.id} className="hover:bg-ground/60">
              <td className="px-5 py-3">
                <Link href={`/admin/seo/${r.id}`} className="flex items-center gap-2.5 font-medium hover:underline">
                  <span aria-hidden className={`size-2 shrink-0 rounded-full ${DOT[r.health]}`} />
                  {r.name}
                </Link>
                <p className={`ml-[18px] text-xs ${r.health === "act" ? "text-stop" : r.health === "watch" ? "text-look" : "text-muted"}`}>{r.note}</p>
              </td>
              <td className="px-3 py-3">{r.linked.gsc ? <Change m={r.clicks} /> : <span className="text-muted">Not linked</span>}</td>
              <td className="px-3 py-3">{r.linked.gbp ? <Change m={r.calls} /> : <span className="text-muted">Not linked</span>}</td>
              <td className="px-3 py-3">{r.reviews ?? "-"}{r.rating ? <span className="ml-1.5 text-xs text-muted">{r.rating.toFixed(1)}★</span> : null}</td>
              <td className="px-5 py-3 text-right">{r.open ? <a href="#queue" className="font-medium">{r.open}</a> : <span className="text-muted">0</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Background({ linked, account }: { linked: { at: string; linked: string[]; unmatched: string[] } | null; account: string | null }) {
  return (
    <section aria-labelledby="bg" className="max-w-3xl text-sm text-muted">
      <h2 id="bg" className="font-medium text-ink">Running on its own</h2>
      <p className="mt-1">
        Every morning from 5am each client&rsquo;s site, Search Console and Business Profile are checked and new cards land here. Reviews sync every 30 minutes, map rankings scan on Mondays, and approved changes go live through pull requests with a preview.
        {account ? ` Google: ${account}.` : ""}
      </p>
      {linked && linked.unmatched.length > 0 && (
        <p className="mt-2">Still waiting for Google access: {linked.unmatched.join("; ")}. Share the property or profile with the Google account above and it links itself the next morning.</p>
      )}
    </section>
  );
}
