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
        className={`relative flex items-center px-2 py-3 font-medium transition-colors after:absolute after:top-full after:left-1/2 after:h-7 after:w-4 after:origin-top after:-translate-x-1/2 after:bookmark after:transition-transform ${
          active ? "text-ink" : "text-soft after:scale-y-0 hover:text-ink"
        }`}
      >
        {label}
      </Link>
    );
  });
}
