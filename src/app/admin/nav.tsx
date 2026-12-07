"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** Top navigation. The current section is underlined, so it's clear where you are without a heading. */
export function AdminNav({ links }: { links: { href: string; label: string }[] }) {
  const path = usePathname();
  const current = (href: string) => (href === "/admin" ? path === "/admin" : path.startsWith(href));
  return (
    <nav className="-mb-3 flex flex-wrap gap-6 text-sm">
      {links.map((l) => (
        <Link
          key={l.href}
          href={l.href}
          aria-current={current(l.href) ? "page" : undefined}
          className={`border-b-2 pb-3 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-go ${current(l.href) ? "border-ink font-medium text-ink" : "border-transparent text-muted hover:text-ink"}`}
        >
          {l.label}
        </Link>
      ))}
    </nav>
  );
}
