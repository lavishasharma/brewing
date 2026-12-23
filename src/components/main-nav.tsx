"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", label: "Trails" },
  { href: "/events", label: "Events" },
  { href: "/plan", label: "Plan my day" },
];

export function MainNav() {
  return <MainNavLinks pathname={usePathname()} />;
}

/** Without a pathname nothing is marked as current: the first paint, before the address is known. */
export function MainNavLinks({ pathname = "" }: { pathname?: string }) {
  return LINKS.map(({ href, label }) => {
    const active =
      href === "/"
        ? pathname === "/" || pathname.startsWith("/trails")
        : pathname.startsWith(href);
    return (
      <Link
        key={href}
        href={href}
        aria-current={active ? "page" : undefined}
        className={`border-b-[3px] px-2 pt-3 pb-2.5 font-medium transition-colors ${
          active ? "border-signal text-ink" : "border-transparent text-soft hover:text-ink"
        }`}
      >
        {label}
      </Link>
    );
  });
}
