import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Not found" };

export default function NotFound() {
  return (
    <div className="mx-auto max-w-2xl px-4 pt-20 text-center sm:px-6">
      <h1 className="text-5xl font-extrabold tracking-tight">This line ends here.</h1>
      <p className="mt-4 text-lg text-soft">
        The page does not exist, or it is a private trail you cannot see.
      </p>
      <Link href="/" className="btn btn-ribbon mt-6">
        Back to all trails
      </Link>
    </div>
  );
}
