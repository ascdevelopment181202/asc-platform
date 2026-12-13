import Link from "next/link";

// Shared look for the lead flow screens: frosted glass panels over a soft colour wash.

export const glass = "rounded-3xl border border-white/70 bg-white/65 shadow-[0_10px_40px_-12px_rgba(15,23,32,0.18)] backdrop-blur-xl";
export const glassSoft = "rounded-2xl border border-white/70 bg-white/55 backdrop-blur-lg";
export const pill = "inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold";

export function Wash({ children }: { children: React.ReactNode }) {
  return (
    <div className="-m-4 min-h-[calc(100dvh-4rem)] bg-[radial-gradient(900px_500px_at_0%_0%,rgba(56,189,248,0.18),transparent_60%),radial-gradient(800px_500px_at_100%_0%,rgba(129,140,248,0.18),transparent_60%),radial-gradient(700px_400px_at_50%_100%,rgba(52,211,153,0.12),transparent_60%)] p-4 sm:-m-6 sm:p-6">
      {children}
    </div>
  );
}

export function FlowNav({ token, active, counts }: { token: string; active: "board" | "approve" | "prices" | "setup"; counts?: { approve?: number } }) {
  const tabs: [typeof active, string, string][] = [
    ["board", "Board", `/crm/${token}/flow`],
    ["approve", "Monday approvals", `/crm/${token}/flow/approve`],
    ["prices", "Price list", `/crm/${token}/flow/prices`],
    ["setup", "Setup", `/crm/${token}/flow/setup`],
  ];
  return (
    <nav className={`${glassSoft} mb-5 inline-flex max-w-full gap-1 overflow-x-auto p-1`}>
      {tabs.map(([k, label, href]) => (
        <Link key={k} href={href} className={`flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2 text-sm font-semibold transition ${active === k ? "bg-slate-900 text-white shadow" : "text-slate-600 hover:bg-white/70"}`}>
          {label}
          {k === "approve" && !!counts?.approve && <span className={`${pill} ${active === k ? "bg-white/20 text-white" : "bg-emerald-500 text-white"}`}>{counts.approve}</span>}
        </Link>
      ))}
    </nav>
  );
}

export const STAGE_TONE: Record<string, { dot: string; chip: string }> = {
  new: { dot: "bg-sky-500", chip: "bg-sky-100/80 text-sky-800" },
  needs_info: { dot: "bg-amber-500", chip: "bg-amber-100/80 text-amber-800" },
  ready_to_quote: { dot: "bg-emerald-500", chip: "bg-emerald-100/80 text-emerald-800" },
  quoted: { dot: "bg-violet-500", chip: "bg-violet-100/80 text-violet-800" },
  won: { dot: "bg-orange-500", chip: "bg-orange-100/80 text-orange-800" },
  booked: { dot: "bg-blue-600", chip: "bg-blue-100/80 text-blue-800" },
  done: { dot: "bg-teal-500", chip: "bg-teal-100/80 text-teal-800" },
  lost: { dot: "bg-rose-500", chip: "bg-rose-100/80 text-rose-800" },
};

export const pounds = (pence: number | null | undefined) => (pence == null ? "" : new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP", maximumFractionDigits: pence % 100 ? 2 : 0 }).format(pence / 100));
