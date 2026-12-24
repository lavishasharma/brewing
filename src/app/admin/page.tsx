import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Field, PageTitle } from "@/components/field";
import { ActionButton, ActionForm, FormMessage, SubmitButton } from "@/components/form";
import { decideClaim, unlockAdmin, unpublishTrail } from "@/lib/actions/account";
import { adminPasscode } from "@/lib/admin";
import { asSystem } from "@/lib/db";
import { aiUsage } from "@/lib/queries/admin";
import { listPendingClaims } from "@/lib/queries/claims";
import { listTrails } from "@/lib/queries/trails";
import { readAsViewer } from "@/lib/read";

export const metadata: Metadata = { title: "Admin", robots: { index: false } };

export default function AdminPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 pt-10 sm:px-6">
      <PageTitle title="Admin" />
      <Suspense fallback={<div className="h-64" />}>
        <Admin />
      </Suspense>
    </div>
  );
}

const DAYS = 30;

async function Admin() {
  const data = await readAsViewer(async (q, viewer) =>
    viewer?.isAdmin
      ? {
          claims: await listPendingClaims(q, viewer.id),
          trails: (await listTrails(q, { sort: "new", limit: 30 })).filter((t) => !t.isSample),
        }
      : null,
  );
  if (!data) return <Unlock />;
  const usage = await asSystem((q) => aiUsage(q, DAYS));

  return (
    <div className="space-y-12">
      <section>
        <h2 className="text-2xl font-bold tracking-tight">Ownership claims</h2>
        {data.claims.length === 0 ? (
          <p className="mt-2 text-soft">Nothing is waiting.</p>
        ) : (
          <ul className="mt-3 space-y-3">
            {data.claims.map((claim) => (
              <li key={claim.id} className="rounded-xl border border-rule bg-card p-4">
                <p>
                  <Link href={`/spots/${claim.spotId}`} className="font-semibold underline underline-offset-4">
                    {claim.spotName}
                  </Link>{" "}
                  <span className="text-soft">
                    {claim.spotKind === "kiosk" ? "stall" : "place"}
                    {claim.areaName && ` in ${claim.areaName}`}, claimed by {claim.claimant}
                  </span>
                </p>
                <p className="mt-2 break-words whitespace-pre-line">{claim.evidence}</p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <ActionButton action={decideClaim.bind(null, claim.id, true)} className="btn btn-ribbon">
                    Approve
                  </ActionButton>
                  <ActionButton action={decideClaim.bind(null, claim.id, false)}>Reject</ActionButton>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="text-2xl font-bold tracking-tight">Newest public trails</h2>
        {data.trails.length === 0 ? (
          <p className="mt-2 text-soft">Visitors have not shared any yet.</p>
        ) : (
          <ul className="mt-3 divide-y divide-rule rounded-xl border border-rule bg-card">
            {data.trails.map((trail) => (
              <li key={trail.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5">
                <span className="min-w-0 flex-1">
                  <Link href={`/trails/${trail.id}`} className="font-medium underline underline-offset-4">
                    {trail.title}
                  </Link>{" "}
                  <span className="text-sm text-soft">by {trail.authorName}</span>
                </span>
                <ActionButton action={unpublishTrail.bind(null, trail.id)} confirm="Make private?">
                  Unpublish
                </ActionButton>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="text-2xl font-bold tracking-tight">Model usage, last {DAYS} days</h2>
        {usage.length === 0 ? (
          <p className="mt-2 text-soft">No model calls yet.</p>
        ) : (
          <div className="mt-3 overflow-x-auto rounded-xl border border-rule bg-card">
            <table className="w-full text-left text-sm tabular-nums">
              <thead className="text-soft">
                <tr className="border-b border-rule [&>th]:px-4 [&>th]:py-2 [&>th]:font-medium">
                  <th>Used for</th>
                  <th>Model</th>
                  <th className="text-right">Calls</th>
                  <th className="text-right">Usable</th>
                  <th className="text-right">Avg tokens</th>
                  <th className="text-right">Avg time</th>
                  <th className="text-right">Cost</th>
                </tr>
              </thead>
              <tbody>
                {usage.map((row) => (
                  <tr key={row.purpose + row.model} className="border-b border-rule last:border-0 [&>td]:px-4 [&>td]:py-2">
                    <td>{row.purpose}</td>
                    <td>{row.model}</td>
                    <td className="text-right">{row.calls}</td>
                    <td className="text-right">{Math.round((100 * row.ok) / row.calls)}%</td>
                    <td className="text-right">{row.averageTokens.toLocaleString("en-IN")}</td>
                    <td className="text-right">{(row.averageMs / 1000).toFixed(1)} s</td>
                    <td className="text-right">${row.costUsd.toFixed(3)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function Unlock() {
  if (!adminPasscode()) {
    return (
      <p className="text-soft">
        Admin access is off. To turn it on, set <code>ADMIN_PASSCODE</code> to at least 12
        characters in the environment and restart the app.
      </p>
    );
  }
  return (
    <ActionForm action={unlockAdmin} className="max-w-sm space-y-4">
      <Field label="Passcode">
        <input className="input" type="password" name="passcode" required autoComplete="off" />
      </Field>
      <SubmitButton>Unlock</SubmitButton>
      <FormMessage />
    </ActionForm>
  );
}
