import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Field, PageTitle } from "@/components/field";
import { ActionButton, ActionForm, FormMessage, SubmitButton } from "@/components/form";
import { TrailCard, TrailGrid, TrailGridSkeleton } from "@/components/trail-card";
import { deleteAccount, rename } from "@/lib/actions/account";
import { listMyClaims } from "@/lib/queries/claims";
import { listTrails } from "@/lib/queries/trails";
import { readAsViewer } from "@/lib/read";

export const metadata: Metadata = { title: "My trails", robots: { index: false } };

export default function MePage() {
  return (
    <div className="mx-auto max-w-6xl px-4 pt-10 sm:px-6">
      <Suspense fallback={<TrailGridSkeleton count={3} />}>
        <Me />
      </Suspense>
    </div>
  );
}

const CLAIM_STATUS = { pending: "Waiting", approved: "Approved", rejected: "Not approved" } as const;

async function Me() {
  const data = await readAsViewer(async (q, viewer) =>
    viewer
      ? {
          viewer,
          mine: await listTrails(q, { userId: viewer.id, sort: "edited", limit: 60 }),
          saved: await listTrails(q, { savedBy: viewer.id, sort: "new", limit: 60 }),
          claims: await listMyClaims(q, viewer.id),
        }
      : null,
  );

  if (!data) {
    return (
      <PageTitle title="My trails">
        <p>
          Nothing here yet. Log a day, save a trail or copy one, and it will be kept with this
          browser. There is no sign-up.
        </p>
        <Link href="/trails/new" className="btn btn-signal mt-5">
          <Plus aria-hidden size={18} />
          Log a day
        </Link>
      </PageTitle>
    );
  }
  const { viewer, mine, saved, claims } = data;

  return (
    <>
      <PageTitle title="My trails" />
      {mine.length > 0 ? (
        <TrailGrid>
          {mine.map((trail) => (
            <TrailCard key={trail.id} trail={trail} showVisibility />
          ))}
        </TrailGrid>
      ) : (
        <p className="text-soft">You have not logged a day yet.</p>
      )}

      <section className="mt-14">
        <h2 className="mb-4 text-2xl font-bold tracking-tight">Saved</h2>
        {saved.length > 0 ? (
          <TrailGrid>
            {saved.map((trail) => (
              <TrailCard key={trail.id} trail={trail} />
            ))}
          </TrailGrid>
        ) : (
          <p className="text-soft">Trails you save show up here.</p>
        )}
      </section>

      {claims.length > 0 && (
        <section className="mt-14">
          <h2 className="mb-3 text-2xl font-bold tracking-tight">Places you claimed</h2>
          <ul className="divide-y divide-rule rounded-xl border border-rule bg-card">
            {claims.map((claim) => (
              <li key={claim.id} className="flex items-center justify-between gap-4 px-4 py-3">
                <Link href={`/spots/${claim.spotId}`} className="font-medium underline underline-offset-4">
                  {claim.spotName}
                </Link>
                <span className={claim.status === "approved" ? "text-good" : "text-soft"}>
                  {CLAIM_STATUS[claim.status]}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-14 max-w-xl">
        <h2 className="mb-1 text-2xl font-bold tracking-tight">Your account</h2>
        <p className="mb-4 text-soft">
          It lives in this browser. Clearing its cookies means losing access to your trails.
        </p>
        <ActionForm action={rename} className="flex flex-wrap items-end gap-3">
          <Field label="Name on your trails" className="min-w-52 flex-1">
            <input className="input" name="name" maxLength={60} required defaultValue={viewer.name} />
          </Field>
          <SubmitButton className="btn btn-line">Save name</SubmitButton>
          <FormMessage />
        </ActionForm>
        <div className="mt-6">
          <ActionButton
            action={deleteAccount}
            confirm="Yes, delete everything"
            className="btn px-0 text-bad hover:underline"
          >
            Delete my account and trails
          </ActionButton>
        </div>
      </section>
    </>
  );
}
