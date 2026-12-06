import type { Metadata, Viewport } from "next";
import { clientLabel } from "@/lib/clients";
import { loadClient } from "../../m/[token]/data";

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const { token } = await params;
  const c = await loadClient(token);
  return {
    title: c ? `${clientLabel(c)} · CRM` : "CRM",
    robots: { index: false, follow: false },
    manifest: `/crm/${token}/manifest`,
    appleWebApp: { capable: true, title: "CRM", statusBarStyle: "default" },
    icons: { apple: "/api/app-icon?s=180", icon: "/api/app-icon?s=192" },
  };
}

export const viewport: Viewport = { themeColor: "#ffffff", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function CrmLayout({ children }: { children: React.ReactNode }) {
  return children;
}
