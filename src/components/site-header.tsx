import { Plus } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { getViewer } from "@/lib/session";
import { MainNav, MainNavLinks } from "./main-nav";

export function SiteHeader() {
  return (
    <header className="relative z-10 bg-card">
      <span
        aria-hidden
        className="cloth cloth-rose hem absolute inset-x-0 top-full h-3.5 border-t-[1.5px] border-lead [--scallop:0.4375rem] [--weave:0.875rem] dark:border-rule"
      />
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-3 px-4 sm:gap-x-6 sm:px-6">
        <Link href="/" className="py-3" aria-label="brewing, home">
          <Wordmark />
        </Link>
        <nav
          aria-label="Main"
          className="order-last -mx-1 flex w-full gap-1 sm:order-none sm:mx-0 sm:w-auto sm:self-stretch"
        >
          <Suspense fallback={<MainNavLinks />}>
            <MainNav />
          </Suspense>
        </nav>
        <div className="ml-auto flex items-center gap-2 py-2">
          <Suspense>
            <Account />
          </Suspense>
          <Link href="/trails/new" className="btn btn-ribbon btn-sm">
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
    <Link href="/me" className="btn btn-line btn-sm" title={`Signed in as ${viewer.name}`}>
      My trails
    </Link>
  );
}

/** "brewing" with a gilt roundel for the dot of the i. */
function Wordmark() {
  return (
    <span className="font-display text-[1.7rem] leading-none font-extrabold tracking-[-0.03em]">
      brew
      <span className="relative">
        i
        <span className="absolute top-[0.34em] left-1/2 size-[0.27em] -translate-x-1/2 rounded-full bg-gilt ring-[0.05em] ring-ink" />
      </span>
      ng
    </span>
  );
}
