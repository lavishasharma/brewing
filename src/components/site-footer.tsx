import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="mt-20 border-t border-rule">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-8 text-sm text-soft sm:px-6 md:flex-row md:justify-between md:gap-10">
        <p className="max-w-prose">
          A portfolio project, not a business. People, events and trails marked “Sample” are made
          up. Cafés, restaurants and pubs are real and come from OpenStreetMap, so hours and details
          can be out of date.
        </p>
        <ul className="flex shrink-0 flex-wrap gap-x-5 gap-y-1">
          <li>
            <a
              className="underline underline-offset-4 hover:text-ink"
              href="https://www.openstreetmap.org/copyright"
            >
              © OpenStreetMap contributors
            </a>
          </li>
          <li>
            <Link className="underline underline-offset-4 hover:text-ink" href="/admin">
              Admin
            </Link>
          </li>
        </ul>
      </div>
    </footer>
  );
}
