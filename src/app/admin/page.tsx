import Link from "next/link";
import { today, type ClientRow, type ContentPiece, type TodayItem } from "@/lib/admin-today";
import { approve, dismiss, done } from "./seo/actions";
import { completeTask } from "./actions";
import { draftReviewReply, postReviewReply, skipReview } from "./today-actions";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const dayName = () => new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/London" });

const go = "inline-flex items-center rounded-md bg-go px-3 py-1.5 text-sm font-medium text-neutral-950 hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-go";
const quiet = "inline-flex items-center rounded-md px-2.5 py-1.5 text-sm text-muted hover:bg-ground hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-go";
const plain = "inline-flex items-center rounded-md border border-rule px-3 py-1.5 text-sm hover:bg-ground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-go";

function headline(approve: number, jobs: number) {
  if (!approve && !jobs) return "Nothing needs you today. Everything is running on its own.";
  const a = approve ? `${approve} ready to approve` : "Nothing to approve";
  const j = jobs ? `${jobs} job${jobs === 1 ? "" : "s"} for you` : "no jobs for you";
  return `${a}, ${j}.`;
}

export default async function Today({ searchParams }: { searchParams: Promise<{ msg?: string; google?: string }> }) {
  const { msg, google } = await searchParams;
  const t = await today();
  const flash = msg ?? google;
  return (
    <div className="space-y-12">
      <section className="max-w-3xl">
        <p className="text-sm text-muted">{dayName()}</p>
        <h1 className="mt-2 text-[2rem] font-semibold leading-[1.15] tracking-tight text-balance sm:text-[2.5rem]">{headline(t.approve.length, t.jobs.length + t.jobsWaiting)}</h1>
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

      <div id="queue" className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <section aria-labelledby="approve" className="overflow-hidden rounded-lg border border-rule bg-white">
          <div className="flex items-baseline justify-between gap-4 border-b border-rule px-5 py-4">
            <h2 id="approve" className="text-lg font-semibold tracking-tight">Approve</h2>
            <p className="text-sm text-muted">Claude has already done these</p>
          </div>
          {t.approve.length ? (
            <ol className="divide-y divide-rule">
              {t.approve.map((i) => <li key={`${i.kind}-${i.id}`}>{i.kind === "seo" ? <SeoRow i={i} /> : i.kind === "review" ? <ReviewRow i={i} /> : null}</li>)}
            </ol>
          ) : (
            <p className="px-5 py-6 text-sm text-muted">Nothing waiting. New work lands here each morning.</p>
          )}
          {(t.writing > 0 || t.links > 0) && (
            <div className="space-y-1 border-t border-rule bg-ground/50 px-5 py-3 text-sm text-muted">
              {t.writing > 0 && <p>{t.writing} more {t.writing === 1 ? "is" : "are"} being written and will be here tomorrow morning.</p>}
              {t.links > 0 && <p>{t.links} link opportunit{t.links === 1 ? "y is" : "ies are"} held for the weekly outreach batch, so you won&rsquo;t be asked to email anyone one by one.</p>}
            </div>
          )}
        </section>

        <div className="space-y-6">
          <section aria-labelledby="jobs" className="overflow-hidden rounded-lg border border-rule bg-white">
            <div className="border-b border-rule px-5 py-4">
              <h2 id="jobs" className="text-lg font-semibold tracking-tight">Your jobs</h2>
              <p className="text-sm text-muted">Only what needs a person</p>
            </div>
            {t.jobs.length ? (
              <ol className="divide-y divide-rule">
                {t.jobs.map((i) => <li key={`${i.kind}-${i.id}`}>{i.kind === "seo" ? <JobRow i={i} /> : i.kind === "task" ? <TaskRow i={i} /> : null}</li>)}
              </ol>
            ) : (
              <p className="px-5 py-6 text-sm text-muted">No jobs. Nice.</p>
            )}
            {t.jobsWaiting > 0 && <p className="border-t border-rule px-5 py-3 text-sm text-muted">{t.jobsWaiting} more waiting. They show up as these get done.</p>}
          </section>
          <Background linked={t.linkLast} account={t.account?.email ?? null} />
        </div>
      </div>

      <ContentWeek pieces={t.content} />

      <section aria-labelledby="clients">
        <div className="flex items-baseline justify-between">
          <h2 id="clients" className="text-lg font-semibold tracking-tight">Clients</h2>
          <Link href="/admin/clients" className="text-sm text-muted hover:text-ink">All clients and onboarding</Link>
        </div>
        <ClientBoard rows={t.rows} />
      </section>
    </div>
  );
}

function Row({ client, children, aside }: { client: string | null; children: React.ReactNode; aside: React.ReactNode }) {
  return (
    <div className="grid gap-x-6 gap-y-3 px-5 py-4 sm:grid-cols-[1fr_auto]">
      <div className="min-w-0">
        <p className="text-xs text-muted">{client ?? "ASC"}</p>
        <div className="mt-0.5">{children}</div>
      </div>
      <div className="flex flex-wrap items-start gap-1 sm:justify-end">{aside}</div>
    </div>
  );
}

/** A job in the narrow column: words first, the one button underneath. */
function Job({ client, children, action }: { client: string | null; children: React.ReactNode; action: React.ReactNode }) {
  return (
    <div className="px-5 py-4">
      <p className="text-xs text-muted">{client ?? "ASC"}</p>
      <div className="mt-0.5">{children}</div>
      <div className="mt-3 flex flex-wrap items-center gap-1">{action}</div>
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
  return (
    <Row
      client={i.client}
      aside={
        <>
          <form action={approve}><Hidden id={i.id} /><button className={go}>{i.state === "failed" ? "Try again" : "Approve"}</button></form>
          <Link href={`/admin/seo/${i.clientId}#${i.id}`} className={quiet}>See it</Link>
          <form action={dismiss}><Hidden id={i.id} /><button className={quiet}>Skip</button></form>
        </>
      }
    >
      <p className="font-medium leading-snug">{i.title}</p>
      {i.why && <p className="mt-1 line-clamp-2 text-sm text-muted">{i.why}</p>}
      {i.state === "failed" && <p className="mt-1 text-sm text-stop">The last attempt didn&rsquo;t go through. See it for why.</p>}
    </Row>
  );
}

function JobRow({ i }: { i: Extract<TodayItem, { kind: "seo" }> }) {
  return (
    <Job
      client={i.client}
      action={
        <>
          <Link href={`/admin/seo/${i.clientId}#${i.id}`} className={plain}>Show me how</Link>
          <form action={done}><Hidden id={i.id} /><button className={quiet}>Done</button></form>
          <form action={dismiss}><Hidden id={i.id} /><button className={quiet}>Skip</button></form>
        </>
      }
    >
      <p className="font-medium leading-snug">{i.title}</p>
      <p className="mt-1 text-sm text-muted">About {i.minutes ?? 5} minutes, steps inside</p>
    </Job>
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
    <Job client={i.client} action={<form action={completeTask}><input type="hidden" name="taskId" value={i.id} /><button className={plain}>Done</button></form>}>
      <p className="font-medium leading-snug">{i.title}</p>
      {i.due && <p className={`mt-1 text-sm ${late ? "text-stop" : "text-muted"}`}>{late ? "Overdue since " : "Due "}{new Date(i.due).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Europe/London" })}</p>}
    </Job>
  );
}

const STATE: Record<ContentPiece["state"], string> = { Writing: "text-muted", Scheduled: "text-muted", "Ready to approve": "text-look", "Going live": "text-look", Live: "text-go", Published: "text-go" };

function ContentWeek({ pieces }: { pieces: ContentPiece[] }) {
  const pages = pieces.filter((p) => p.kind === "page");
  const posts = pieces.filter((p) => p.kind === "post");
  return (
    <section aria-labelledby="content">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="content" className="text-lg font-semibold tracking-tight">This week&rsquo;s content</h2>
        <p className="text-sm text-muted">2 new pages per client a week, written for you to approve. Blog posts publish themselves on Mondays and Thursdays.</p>
      </div>
      {pieces.length ? (
        <div className="mt-3 grid gap-6 md:grid-cols-2">
          {[{ label: "New pages", list: pages, empty: "Planned on the next morning run." }, { label: "Blog posts", list: posts, empty: "The next one goes out on Monday or Thursday morning." }].map((col) => (
            <div key={col.label} className="overflow-hidden rounded-lg border border-rule bg-white">
              <h3 className="border-b border-rule px-5 py-3 text-sm font-medium">{col.label} <span className="text-muted">{col.list.length}</span></h3>
              {col.list.length ? (
                <ul className="divide-y divide-rule">
                  {col.list.map((p, i) => (
                    <li key={i} className="flex items-start justify-between gap-4 px-5 py-3">
                      <div className="min-w-0">
                        <p className="text-xs text-muted">{p.client}</p>
                        {p.url ? <a href={p.url} target="_blank" rel="noreferrer" className="text-sm font-medium hover:underline">{p.title}</a> : <p className="text-sm font-medium">{p.title}</p>}
                      </div>
                      <span className={`shrink-0 text-sm ${STATE[p.state]}`}>{p.state}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="px-5 py-4 text-sm text-muted">{col.empty}</p>
              )}
            </div>
          ))}
        </div>
      ) : (
        <p className="mt-3 rounded-lg border border-rule bg-white px-5 py-4 text-sm text-muted">This week&rsquo;s pages are planned on the next morning run. Each client needs services and towns in their setup.</p>
      )}
    </section>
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
    <section aria-labelledby="bg" className="rounded-lg border border-rule bg-ground px-5 py-4 text-sm text-muted">
      <h2 id="bg" className="font-medium text-ink">Running on its own</h2>
      <p className="mt-1">Site and Google checks every morning, review sync every 30 minutes, map scans on Mondays, approved changes going live hourly. You only hear about these when one fails.</p>
      {linked && linked.unmatched.length > 0 && <p className="mt-2">Waiting for Google access: {linked.unmatched.join("; ")}. Share it with {account ?? "the Google account"} and it links itself the next morning.</p>}
    </section>
  );
}
