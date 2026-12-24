"use client";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto max-w-2xl px-4 pt-20 text-center sm:px-6">
      <h1 className="text-5xl font-extrabold tracking-tight">Service disrupted.</h1>
      <p className="mt-4 text-lg text-soft">Something broke on our side. Your trails are safe.</p>
      <button type="button" onClick={reset} className="btn btn-ribbon mt-6">
        Try again
      </button>
      {error.digest && <p className="mt-6 text-sm text-soft">Reference: {error.digest}</p>}
    </div>
  );
}
