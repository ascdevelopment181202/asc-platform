import Link from "next/link";
import { LEAD_SOURCES, type LeadSource } from "@/lib/crm-desk-pure";
import { stageInfo } from "@/lib/crm";
import type { Stage } from "@/lib/sms";

type Tab = "leads" | "customers" | "tasks" | "reports" | "messages";

export function Shell({ token, business, active, title, actions, children }: { token: string; business: string; active: Tab; title: string; actions?: React.ReactNode; children: React.ReactNode }) {
  const nav: { key: Tab; href: string; label: string }[] = [
    { key: "leads", href: `/crm/${token}`, label: "Leads" },
    { key: "messages", href: `/m/${token}`, label: "Messages" },
    { key: "customers", href: `/crm/${token}/customers`, label: "Customers" },
    { key: "tasks", href: `/crm/${token}/tasks`, label: "Tasks" },
    { key: "reports", href: `/crm/${token}/reports`, label: "Reports" },
  ];
  return (
    <div className="flex min-h-dvh bg-[#f4f5f7] text-neutral-900 antialiased">
      <aside className="flex w-56 shrink-0 flex-col max-md:hidden border-r border-neutral-200 bg-white px-3 py-5 md:flex">
        <p className="px-3 text-xs font-semibold uppercase tracking-wide text-neutral-400">CRM</p>
        <p className="mt-1 px-3 text-sm font-semibold leading-tight">{business}</p>
        <nav className="mt-6 space-y-1">
          {nav.map((n) => (
            <Link key={n.key} href={n.href} className={`block rounded-lg px-3 py-2 text-sm font-medium ${active === n.key ? "bg-neutral-900 text-white" : "text-neutral-700 hover:bg-neutral-100"}`}>
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="mt-auto space-y-1 border-t border-neutral-100 pt-4 text-sm">
          <a href={`/crm/${token}/export?type=leads`} className="block rounded-lg px-3 py-2 text-neutral-600 hover:bg-neutral-100">Export leads (CSV)</a>
          <a href={`/crm/${token}/export?type=customers`} className="block rounded-lg px-3 py-2 text-neutral-600 hover:bg-neutral-100">Export customers (CSV)</a>
          <Link href={`/m/${token}`} className="block rounded-lg px-3 py-2 text-neutral-600 hover:bg-neutral-100">Phone app and messages</Link>
          <Link href={`/m/${token}/report`} className="block rounded-lg px-3 py-2 text-neutral-600 hover:bg-neutral-100">Weekly report</Link>
          <a href={`/m/${token}/report/pdf`} className="block rounded-lg px-3 py-2 text-neutral-600 hover:bg-neutral-100">Weekly report (PDF)</a>
        </div>
      </aside>
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-10 border-b border-neutral-200 bg-white/90 backdrop-blur">
          <div className="flex items-center gap-3 px-5 py-3">
            <h1 className="text-lg font-semibold">{title}</h1>
            <div className="ml-auto flex items-center gap-2">{actions}</div>
          </div>
          <div className="md:hidden"><nav className="flex gap-1 overflow-x-auto px-3 pb-2">
            {nav.map((n) => (
              <Link key={n.key} href={n.href} className={`shrink-0 rounded-full px-3 py-1.5 text-sm ${active === n.key ? "bg-neutral-900 text-white" : "bg-neutral-100 text-neutral-700"}`}>
                {n.label}
              </Link>
            ))}
          </nav></div>
        </header>
        <main className="p-5">{children}</main>
      </div>
    </div>
  );
}

export function SourceBadge({ source }: { source: LeadSource }) {
  const s = LEAD_SOURCES.find((x) => x.key === source)!;
  return <span className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${s.tone}`}>{s.label}</span>;
}

export function StageBadge({ stage }: { stage: Stage | null }) {
  const s = stageInfo(stage);
  if (!s) return <span className="text-xs text-neutral-400">No stage</span>;
  return <span className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${s.tone}`}>{s.label}</span>;
}

export function Card({ title, children, className = "" }: { title?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl border border-neutral-200 bg-white p-5 ${className}`}>
      {title && <h2 className="mb-3 text-sm font-semibold text-neutral-600">{title}</h2>}
      {children}
    </section>
  );
}

export function Stat({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <div className="rounded-2xl border border-neutral-200 bg-white p-4">
      <p className="text-xs font-medium text-neutral-500">{label}</p>
      <p className="mt-1 text-2xl font-semibold tracking-tight">{value}</p>
      {sub && <p className="mt-0.5 text-xs text-neutral-500">{sub}</p>}
    </div>
  );
}

export const btn = "inline-flex items-center rounded-lg bg-neutral-900 px-3 py-2 text-sm font-medium text-white hover:bg-neutral-700";
export const btnQuiet = "inline-flex items-center rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm font-medium text-neutral-800 hover:bg-neutral-50";
export const input = "w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm";
export const select = "rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm";

export function when(iso: string, tz: string) {
  return new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: tz });
}
export function money(p: number | null | undefined) {
  return p == null ? "" : new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP", maximumFractionDigits: 0 }).format(p / 100);
}
