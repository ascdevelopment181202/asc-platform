import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { weekStats } from "@/lib/friday-report";
import { change, fridayHeadline, leadTotal } from "@/lib/friday-report-text";
import { getSettings } from "@/lib/seo/store";
import { env } from "@/lib/env";
import { loadClient, shortWhen, unreadTotal } from "../data";
import { AppShell } from "../ui";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your weekly report", robots: { index: false, follow: false } };

/** The Friday report: the last 7 days against the 7 before, laid out to read on a phone in a minute. */
export default async function Report({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const c = await loadClient(token);
  if (!c) notFound();
  const tz = c.timezone || "Europe/London";
  const now = new Date();
  const [s, unread, seo] = await Promise.all([weekStats(c, now), unreadTotal(c.id), getSettings(c.id).catch(() => null)]);
  const day = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: tz });
  const period = `${day(new Date(now.getTime() - 7 * 86400_000))} to ${day(now)}`;
  const progress = seo?.config?.reportToken ? `${env.appUrl}/progress/${seo.config.reportToken}` : null;
  const w = s.cur;
  const p = s.prev;
  const sources = [
    { label: "Google search", value: w.fromSearch },
    { label: "Google Maps", value: w.fromMaps },
    { label: "AI tools (ChatGPT and others)", value: w.fromAi },
    { label: "Social media", value: w.fromSocial },
    { label: "Direct and other", value: Math.max(0, w.visits - w.fromSearch - w.fromMaps - w.fromAi - w.fromSocial) },
  ];
  const most = Math.max(1, ...sources.map((x) => x.value));

  return (
    <AppShell token={token} active="more" unread={unread} title="Weekly report">
      <div className="space-y-4 p-4">
        <section className="rounded-2xl bg-neutral-900 p-5 text-white shadow-sm">
          <p className="text-xs uppercase tracking-wide text-neutral-400">{period}</p>
          <p className="mt-2 text-5xl font-semibold tracking-tight">{leadTotal(w)}</p>
          <p className="mt-1 text-sm text-neutral-300">leads this week{change(leadTotal(w), leadTotal(p)) ? `, ${change(leadTotal(w), leadTotal(p))}` : ""}</p>
          <p className="mt-3 text-sm text-neutral-300">{fridayHeadline(s)}</p>
        </section>

        <Block title="Leads">
          <div className="grid grid-cols-2 gap-2">
            <Tile value={w.enquiries} was={p.enquiries} label="Quote requests from the website" />
            <Tile value={w.textedBack} was={p.textedBack} label="Missed calls texted back" />
            <Tile value={w.messages} was={p.messages} label="Texts from customers" />
            <Tile value={w.callTaps} was={p.callTaps} label="Taps on your phone number" />
            <Tile value={w.booked} was={p.booked} label="Appointments booked" />
            <Tile value={w.missedCalls} was={p.missedCalls} label="Missed calls in total" />
          </div>
          {s.leads.length > 0 && (
            <ul className="mt-3 divide-y divide-neutral-100 overflow-hidden rounded-2xl bg-white shadow-sm">
              {s.leads.map((l) => (
                <li key={l.created_at + l.name} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                  <span className="min-w-0">
                    <span className="font-medium">{l.name}</span>
                    <span className="block truncate text-neutral-500">{[l.service, l.postcode].filter(Boolean).join(" · ") || "Quote request"}</span>
                  </span>
                  <span className="shrink-0 text-xs text-neutral-400">{shortWhen(l.created_at, tz)}</span>
                </li>
              ))}
            </ul>
          )}
        </Block>

        <Block title="Website">
          <div className="grid grid-cols-2 gap-2">
            <Tile value={w.visits} was={p.visits} label="Visitors" />
            <Tile value={w.fromAi} was={p.fromAi} label="Sent by AI search" />
          </div>
          {w.visits > 0 && (
            <div className="mt-3 space-y-2.5 rounded-2xl bg-white p-4 shadow-sm">
              <p className="text-xs font-medium uppercase tracking-wide text-neutral-500">Where visitors came from</p>
              {sources.map((x) => (
                <div key={x.label}>
                  <div className="flex justify-between text-sm"><span>{x.label}</span><span className="font-medium">{x.value}</span></div>
                  <div className="mt-1 h-1.5 rounded-full bg-neutral-100"><div className="h-1.5 rounded-full bg-[#2a78d6]" style={{ width: `${Math.round((x.value / most) * 100)}%` }} /></div>
                </div>
              ))}
            </div>
          )}
        </Block>

        <Block title="Google reviews">
          <div className="grid grid-cols-2 gap-2">
            <Tile value={w.reviews} was={p.reviews} label="New reviews" />
            <Tile value={w.reviewRequests} was={p.reviewRequests} label="Review requests sent" />
          </div>
          {s.reviewCount !== null && <p className="mt-2 px-1 text-sm text-neutral-600">{s.reviewCount} reviews in total{s.rating ? `, ${s.rating} stars` : ""}.</p>}
          {s.newReviews.length > 0 && (
            <ul className="mt-2 space-y-2">
              {s.newReviews.map((r) => (
                <li key={r.created_at} className="rounded-2xl bg-white p-4 text-sm shadow-sm">
                  <p className="font-medium">{"★".repeat(r.rating ?? 0)} <span className="font-normal text-neutral-500">{r.reviewer_name ?? "A customer"}</span></p>
                  {r.comment && <p className="mt-1 text-neutral-700">{r.comment.slice(0, 220)}{r.comment.length > 220 ? "..." : ""}</p>}
                </li>
              ))}
            </ul>
          )}
        </Block>

        <Block title="What we did this week">
          <div className="rounded-2xl bg-white p-4 text-sm shadow-sm">
            {s.done.length ? (
              <ul className="space-y-1.5 text-neutral-700">{s.done.slice(0, 10).map((d, i) => <li key={i} className="flex gap-2"><span aria-hidden className="text-neutral-400">•</span><span>{d}</span></li>)}</ul>
            ) : (
              <p className="text-neutral-600">Nothing logged here yet this week. Ayush will cover the work on your Monday call.</p>
            )}
          </div>
        </Block>

        {progress && <a href={progress} className="block rounded-2xl bg-white p-4 text-sm font-medium text-[#2a78d6] shadow-sm">Google rankings, Maps positions and AI search in detail ›</a>}
        <a href={`/m/${token}/report/pdf`} className="block rounded-2xl bg-white p-4 text-sm font-medium text-[#2a78d6] shadow-sm">Download this report as a PDF ›</a>
        <Link href={`/m/${token}/jobs`} className="block rounded-2xl bg-white p-4 text-sm font-medium text-[#2a78d6] shadow-sm">Open your leads in the jobs pipeline ›</Link>
        <p className="pt-2 text-center text-xs text-neutral-500">Sent every Friday at 9am. Questions? Call or text {env.contactPhone}.</p>
      </div>
    </AppShell>
  );
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 px-1 text-sm font-semibold text-neutral-600">{title}</h2>
      {children}
    </section>
  );
}

function Tile({ value, was, label }: { value: number; was: number; label: string }) {
  const diff = change(value, was);
  return (
    <div className="rounded-2xl bg-white p-4 shadow-sm">
      <p className="text-3xl font-semibold tracking-tight">{value.toLocaleString("en-GB")}</p>
      <p className="mt-0.5 text-xs text-neutral-600">{label}</p>
      {diff && <p className={`mt-1 text-xs ${value > was ? "text-emerald-600" : value < was ? "text-neutral-400" : "text-neutral-400"}`}>{diff}</p>}
    </div>
  );
}
