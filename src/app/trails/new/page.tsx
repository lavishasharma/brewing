import type { Metadata } from "next";
import { Suspense } from "react";
import { Field, PageTitle } from "@/components/field";
import { ActionForm, FormMessage, SubmitButton } from "@/components/form";
import { createTrail } from "@/lib/actions/trails";
import { listAreas } from "@/lib/queries/spots";
import { readPublic } from "@/lib/read";
import { todayInCity } from "@/lib/time";

export const metadata: Metadata = { title: "Log a day" };

export default function NewTrailPage() {
  return (
    <div className="mx-auto max-w-2xl px-4 pt-10 sm:px-6">
      <PageTitle title="Log a day">
        <p>
          Name it now, add the stops next. It stays private until you share it. No sign-up: your
          trails are kept with this browser.
        </p>
      </PageTitle>
      <Suspense fallback={<div className="h-80" />}>
        <NewTrailForm />
      </Suspense>
    </div>
  );
}

async function NewTrailForm() {
  const areas = await readPublic(listAreas);
  return (
    <ActionForm action={createTrail} className="space-y-5">
      <Field label="Title">
        <input
          className="input"
          name="title"
          maxLength={120}
          required
          placeholder="Two coffees and a kebab"
        />
      </Field>
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <Field label="Where it starts">
          <select className="input" name="areaId" defaultValue="">
            <option value="">Somewhere else in Delhi</option>
            {areas.map((area) => (
              <option key={area.id} value={area.id}>
                {area.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Date" hint="Stalls show up on the days their event runs.">
          <input className="input" type="date" name="walkedOn" defaultValue={todayInCity()} />
        </Field>
      </div>
      <SubmitButton>Start adding stops</SubmitButton>
      <FormMessage />
    </ActionForm>
  );
}
