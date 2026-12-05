import type { Metadata } from "next";
import { clientLabel } from "@/lib/clients";
import { loadClient } from "../../m/[token]/data";

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const c = await loadClient((await params).token);
  return { title: c ? `${clientLabel(c)} · CRM` : "CRM", robots: { index: false, follow: false } };
}

export default function CrmLayout({ children }: { children: React.ReactNode }) {
  return children;
}
