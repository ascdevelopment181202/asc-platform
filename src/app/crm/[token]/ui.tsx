import Link from "next/link";
import { LEAD_SOURCES, type LeadSource } from "@/lib/crm-desk-pure";
import { stageInfo } from "@/lib/crm";
import { db } from "@/lib/supabase";
import type { Stage } from "@/lib/sms";

type Tab = "leads" | "flow" | "customers" | "tasks" | "reports" | "messages" | "website";

const PATHS: Record<string, string> = {
  leads: "M4 13h4l2 3h4l2-3h4M4 13l2.5-7h11L20 13v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z",
  flow: "M4 6h6v4H4zM14 14h6v4h-6zM7 10v4a2 2 0 0 0 2 2h5M17 14v-4a2 2 0 0 0-2-2h-5",
  messages: "M4 5h16v11H8l-4 4z",
  customers: "M16 19v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1M9.5 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6M21 19v-1a4 4 0 0 0-3-3.9M15.5 4.1a3 3 0 0 1 0 5.8",
  tasks: "M9 11l3 3 8-8M20 12v7a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h11",
  reports: "M4 20V10M10 20V4M16 20v-7M22 20H2",
  phone: "M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2",
  text: "M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12",
  mail: "M4 6h16v12H4zM4 7l8 6 8-6",
  download: "M12 4v11M7 10l5 5 5-5M5 20h14",
  report: "M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6",
  plus: "M12 5v14M5 12h14",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14M21 21l-4.3-4.3",
  arrow: "M5 12h14M13 6l6 6-6 6",
  board: "M4 4h5v16H4zM10 4h5v10h-5zM16 4h4v13h-4z",
  list: "M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01",
  bell: "M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10 21h4",
  pound: "M17 19H7c2-2 2-4 2-7V9a3 3 0 0 1 6-1M7 13h7",
  spark: "M3 17l5-5 4 4 8-8M15 8h5v5",
  website: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M3.6 9h16.8M3.6 15h16.8M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18",
  settings: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1",
};

export function Icon({ name, className = "h-4 w-4" }: { name: keyof typeof PATHS | string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d={PATHS[name] ?? ""} />
    </svg>
  );
}

export function WhatsAppIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden>
      <path d="M12 2.2a9.8 9.8 0 0 0-8.4 14.8L2.2 21.8l4.9-1.3A9.8 9.8 0 1 0 12 2.2zm0 17.8a8 8 0 0 1-4.1-1.1l-.3-.2-2.9.8.8-2.8-.2-.3A8 8 0 1 1 12 20zm4.4-6c-.2-.1-1.4-.7-1.7-.8-.2-.1-.4-.1-.5.1l-.8.9c-.1.2-.3.2-.5.1a6.6 6.6 0 0 1-3.3-2.9c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.5-.4h-.5a.9.9 0 0 0-.7.3 2.8 2.8 0 0 0-.9 2.1 4.9 4.9 0 0 0 1 2.6 11.2 11.2 0 0 0 4.3 3.8c1.6.7 2.2.7 3 .6.5-.1 1.4-.6 1.6-1.1.2-.6.2-1 .1-1.1l-.5-.4z" />
    </svg>
  );
}

const AVATAR_TONES = ["bg-sky-100 text-sky-800", "bg-violet-100 text-violet-800", "bg-amber-100 text-amber-800", "bg-emerald-100 text-emerald-800", "bg-rose-100 text-rose-800", "bg-indigo-100 text-indigo-800", "bg-teal-100 text-teal-800"];
export function initials(name: string | null | undefined, fallback = "?") {
  const w = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (!w.length) return fallback;
  return ((w[0][0] ?? "") + (w.length > 1 ? w[w.length - 1][0] : "")).toUpperCase();
}
export function Avatar({ name, seed, size = "h-9 w-9 text-xs" }: { name: string | null | undefined; seed: string; size?: string }) {
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return <span className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold ${size} ${AVATAR_TONES[h % AVATAR_TONES.length]}`} aria-hidden>{initials(name, "#")}</span>;
}

/** A WhatsApp link for a real phone number, or null for Messenger/Instagram ids. */
/** A dialable +44... number from what a lead typed (07..., 7..., 44..., +44...), or null for Messenger/Instagram ids. */
export function e164(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const p = phone.replace(/[\s().-]/g, "");
  if (/^\+\d{8,15}$/.test(p)) return p;
  if (/^0\d{10}$/.test(p)) return `+44${p.slice(1)}`;
  if (/^44\d{10}$/.test(p)) return `+${p}`;
  if (/^7\d{9}$/.test(p)) return `+44${p}`;
  return null;
}
export function waLink(phone: string | null | undefined, text?: string) {
  const p = e164(phone);
  if (!p) return null;
  return `https://wa.me/${p.slice(1)}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}
export const isRealPhone = (p: string | null | undefined) => !!e164(p);

async function navCounts(clientId: string) {
  const now = new Date().toISOString();
  const [leads, tasks, site, settings, flow] = await Promise.all([
    db().from("contacts").select("id", { count: "exact", head: true }).eq("client_id", clientId).eq("stage", "new"),
    db().from("contact_tasks").select("id", { count: "exact", head: true }).eq("client_id", clientId).is("done_at", null).lte("due_at", now),
    db().from("client_integrations").select("site").eq("client_id", clientId).maybeSingle<{ site: unknown }>(),
    db().from("seo_settings").select("config").eq("client_id", clientId).maybeSingle<{ config: { leadFlow?: { enabled?: boolean } } | null }>(),
    db().from("leads").select("id", { count: "exact", head: true }).eq("client_id", clientId).eq("stage", "ready_to_quote"),
  ]);
  return { leads: leads.count ?? 0, tasks: tasks.count ?? 0, site: !!site.data?.site, flow: !!settings.data?.config?.leadFlow, ready: flow.count ?? 0 }; // the tab shows once ASC starts setup, so the client can fill it in before it goes live
}

export async function Shell({ token, clientId, business, active, title, subtitle, actions, children }: { token: string; clientId?: string; business: string; active: Tab; title: string; subtitle?: string; actions?: React.ReactNode; children: React.ReactNode }) {
  const counts = clientId ? await navCounts(clientId).catch(() => ({ leads: 0, tasks: 0, site: false, flow: false, ready: 0 })) : { leads: 0, tasks: 0, site: false, flow: false, ready: 0 };
  const nav: { key: Tab; href: string; label: string; badge?: number; tone?: string }[] = [
    { key: "leads", href: `/crm/${token}`, label: "Leads", badge: counts.leads, tone: "bg-sky-500" },
    ...(counts.flow ? [{ key: "flow" as Tab, href: `/crm/${token}/flow`, label: "Lead flow", badge: counts.ready, tone: "bg-emerald-500" }] : []),
    { key: "messages", href: `/m/${token}`, label: "Messages" },
    { key: "customers", href: `/crm/${token}/customers`, label: "Customers" },
    { key: "tasks", href: `/crm/${token}/tasks`, label: "Tasks", badge: counts.tasks, tone: "bg-rose-500" },
    { key: "reports", href: `/crm/${token}/reports`, label: "Reports" },
    ...(counts.site ? [{ key: "website" as Tab, href: `/crm/${token}/website`, label: "Website" }] : []),
  ];
  return (
    <div className="flex min-h-dvh bg-[#f5f6f8] text-neutral-900 antialiased">
      <aside className="sticky top-0 h-dvh w-60 shrink-0 flex-col max-md:hidden md:flex bg-[#0f1720] px-3 py-5 text-neutral-300">
        <div className="flex items-center gap-3 px-2">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-sky-400 to-indigo-500 text-sm font-bold text-white shadow-lg shadow-sky-500/20">{initials(business)}</span>
          <div className="min-w-0"><p className="truncate text-sm font-semibold text-white">{business}</p><p className="text-xs text-neutral-500">CRM</p></div>
        </div>
        <nav className="mt-8 space-y-1">
          {nav.map((n) => (
            <Link key={n.key} href={n.href} className={`group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${active === n.key ? "bg-white/10 text-white" : "text-neutral-400 hover:bg-white/5 hover:text-white"}`}>
              <Icon name={n.key} className={`h-[18px] w-[18px] ${active === n.key ? "text-sky-400" : ""}`} />
              {n.label}
              {!!n.badge && <span className={`ml-auto rounded-full px-2 py-0.5 text-[11px] font-semibold text-white ${n.tone}`}>{n.badge}</span>}
            </Link>
          ))}
        </nav>
        <div className="mt-auto space-y-1 border-t border-white/10 pt-4 text-sm">
          <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">Downloads</p>
          <a href={`/crm/${token}/export?type=leads`} className="flex items-center gap-3 rounded-xl px-3 py-2 text-neutral-400 hover:bg-white/5 hover:text-white"><Icon name="download" />Leads (CSV)</a>
          <a href={`/crm/${token}/export?type=customers`} className="flex items-center gap-3 rounded-xl px-3 py-2 text-neutral-400 hover:bg-white/5 hover:text-white"><Icon name="download" />Customers (CSV)</a>
          <Link href={`/m/${token}/report`} className="flex items-center gap-3 rounded-xl px-3 py-2 text-neutral-400 hover:bg-white/5 hover:text-white"><Icon name="report" />Weekly report</Link>
          <Link href={`/crm/${token}/settings`} className="flex items-center gap-3 rounded-xl px-3 py-2 text-neutral-400 hover:bg-white/5 hover:text-white"><Icon name="settings" />Settings</Link>
        </div>
      </aside>
      <div className="min-w-0 flex-1 pb-20 md:pb-0">
        <header className="sticky top-0 z-20 border-b border-neutral-200/80 bg-white/85 backdrop-blur-md">
          <div className="flex items-center gap-3 px-4 py-3 sm:px-6">
            <span className="h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-sky-400 to-indigo-500 text-xs font-bold text-white max-md:flex md:hidden">{initials(business)}</span>
            <div className="min-w-0">
              <h1 className="truncate text-lg font-semibold tracking-tight">{title}</h1>
              {subtitle && <p className="truncate text-xs text-neutral-500">{subtitle}</p>}
            </div>
            <div className="ml-auto flex items-center gap-2">{actions}</div>
          </div>
        </header>
        <main className="mx-auto max-w-[1400px] p-4 sm:p-6">{children}</main>
      </div>
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-neutral-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur max-md:flex md:hidden">
        {nav.map((n) => (
          <Link key={n.key} href={n.href} className={`relative flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] font-medium ${active === n.key ? "text-neutral-900" : "text-neutral-500"}`}>
            <Icon name={n.key} className={`h-5 w-5 ${active === n.key ? "text-sky-600" : ""}`} />
            {n.label}
            {!!n.badge && <span className={`absolute right-[calc(50%-20px)] top-1 min-w-4 rounded-full px-1 text-[10px] font-semibold leading-4 text-white ${n.tone}`}>{n.badge}</span>}
          </Link>
        ))}
      </nav>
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

export function Card({ title, children, className = "", action }: { title?: string; children: React.ReactNode; className?: string; action?: React.ReactNode }) {
  return (
    <section className={`rounded-2xl border border-neutral-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)] ${className}`}>
      {(title || action) && <div className="mb-3 flex items-center gap-2">{title && <h2 className="text-sm font-semibold text-neutral-800">{title}</h2>}<div className="ml-auto">{action}</div></div>}
      {children}
    </section>
  );
}

export function Stat({ label, value, sub, icon, tone = "bg-neutral-100 text-neutral-700", trend }: { label: string; value: string | number; sub?: string; icon?: string; tone?: string; trend?: { up: boolean; text: string } | null }) {
  return (
    <div className="rounded-2xl border border-neutral-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
      <div className="flex items-center gap-2">
        {icon && <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${tone}`}><Icon name={icon} /></span>}
        <p className="text-xs font-medium text-neutral-500">{label}</p>
      </div>
      <p className="mt-2 text-[26px] font-semibold leading-none tracking-tight">{value}</p>
      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs">
        {trend && <span className={`rounded-full px-1.5 py-0.5 font-semibold ${trend.up ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>{trend.text}</span>}
        {sub && <span className="text-neutral-500">{sub}</span>}
      </div>
    </div>
  );
}

export function Flash({ ok, err }: { ok?: string; err?: string }) {
  if (!ok && !err) return null;
  return <p className={`mb-4 rounded-xl px-4 py-3 text-sm font-medium ${err ? "bg-red-50 text-red-800 ring-1 ring-red-100" : "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-100"}`}>{err ?? ok}</p>;
}

export const btn = "inline-flex items-center justify-center gap-2 rounded-xl bg-neutral-900 px-3.5 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-neutral-700";
export const btnQuiet = "inline-flex items-center justify-center gap-2 rounded-xl border border-neutral-200 bg-white px-3.5 py-2 text-sm font-medium text-neutral-800 shadow-sm transition hover:bg-neutral-50";
export const btnWa = "inline-flex items-center justify-center gap-2 rounded-xl bg-[#25d366] px-3.5 py-2 text-sm font-semibold text-[#0b2e1a] shadow-sm transition hover:bg-[#1fbe5b]";
export const input = "w-full rounded-xl border border-neutral-200 bg-white px-3 py-2 text-sm shadow-sm outline-none transition focus:border-neutral-400 focus:ring-4 focus:ring-neutral-100";
export const select = "rounded-xl border border-neutral-200 bg-white px-3 py-2 text-sm shadow-sm outline-none focus:border-neutral-400";

export function when(iso: string, tz: string) {
  return new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: tz });
}
export function ago(iso: string) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)}d ago`;
  return `${Math.floor(s / (86400 * 7))}w ago`;
}
export function money(p: number | null | undefined) {
  return p == null ? "" : new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP", maximumFractionDigits: 0 }).format(p / 100);
}
