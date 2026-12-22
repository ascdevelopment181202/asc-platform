import { Schibsted_Grotesk } from "next/font/google";
import { seoEnv } from "@/lib/env";
import { AdminNav } from "./nav";

export const metadata = { title: "ASC Admin", robots: { index: false } };

const grotesk = Schibsted_Grotesk({ subsets: ["latin"], display: "swap", variable: "--font-admin" });

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const links = [
    { href: "/admin", label: "Today" },
    { href: "/admin/clients", label: "Clients" },
    ...(seoEnv.on() ? [{ href: "/admin/seo", label: "SEO" }, { href: "/admin/gbp", label: "Google Profile" }] : []),
    { href: "/admin/contracts", label: "Contracts" },
    { href: "/admin/usage", label: "Costs" },
    { href: "/admin/guide", label: "Guide" },
  ];
  return (
    <div className={`${grotesk.className} admin-dark min-h-screen bg-ground text-ink`}>
      <header className="border-b border-rule bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-8 gap-y-2 px-6 py-3">
          <span className="text-[15px] font-semibold tracking-tight">ASC</span>
          <AdminNav links={links} />
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-6 py-8">{children}</main>
    </div>
  );
}
