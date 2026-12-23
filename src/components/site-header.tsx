import { Plus } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { getViewer } from "@/lib/session";
import { MainNav, MainNavLinks } from "./main-nav";

export function SiteHeader() {
  return (
    <header className="border-b border-rule bg-card">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 px-4 sm:px-6">
        <Link href="/" className="py-3" aria-label="brewing, home">
          <Wordmark />
        </Link>
        <nav
          aria-label="Main"
          className="order-last -mx-1 flex w-full gap-1 sm:order-none sm:mx-0 sm:w-auto"
        >
          <Suspense fallback={<MainNavLinks />}>
            <MainNav />
          </Suspense>
        </nav>
        <div className="ml-auto flex items-center gap-2 py-2">
          <Suspense>
            <Account />
          </Suspense>
          <Link href="/trails/new" className="btn btn-signal">
            <Plus aria-hidden size={18} />
            Log a day
          </Link>
        </div>
      </div>
    </header>
  );
}

async function Account() {
  const viewer = await getViewer();
  if (!viewer) return null;
  return (
    <Link href="/me" className="btn btn-line px-3" title={`Signed in as ${viewer.name}`}>
      My trails
    </Link>
  );
}

/** "brewing" with a signal-yellow station covering the dot of the i. */
function Wordmark() {
  return (
    <span className="font-display text-[1.7rem] leading-none font-extrabold tracking-[-0.045em]">
      brew
      <span className="relative">
        i
        <span className="absolute top-[0.1em] left-1/2 size-[0.27em] -translate-x-1/2 rounded-full bg-signal ring-[0.05em] ring-ink" />
      </span>
      ng
    </span>
  );
}
