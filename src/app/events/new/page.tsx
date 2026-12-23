import type { Metadata } from "next";
import { Suspense } from "react";
import { Field, PageTitle } from "@/components/field";
import { ActionForm, FormMessage, SubmitButton } from "@/components/form";
import { PinPicker } from "@/components/pin-picker";
import { addEvent } from "@/lib/actions/spots";
import { readPublic } from "@/lib/read";
import { todayInCity } from "@/lib/time";

export const metadata: Metadata = { title: "Add an event" };

export default function NewEventPage() {
  return (
    <div className="mx-auto max-w-2xl px-4 pt-10 sm:px-6">
      <PageTitle title="Add an event">
        <p>A food festival, night market or fair. You can add its stalls next.</p>
      </PageTitle>
      <Suspense fallback={<div className="h-screen" />}>
        <EventForm />
      </Suspense>
    </div>
  );
}

async function EventForm() {
  const today = await readPublic(async () => todayInCity());
  return (
    <ActionForm action={addEvent} className="space-y-5">
      <Field label="Name">
        <input className="input" name="name" minLength={3} maxLength={120} required />
      </Field>
      <Field label="Venue">
        <input className="input" name="venue" minLength={2} maxLength={120} required placeholder="Sunder Nursery" />
      </Field>
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <Field label="First day">
          <input className="input" type="date" name="startsOn" required defaultValue={today} />
        </Field>
        <Field label="Last day">
          <input className="input" type="date" name="endsOn" required min={today} defaultValue={today} />
        </Field>
        <Field label="Opens">
          <input className="input" type="time" name="opensAt" required defaultValue="12:00" />
        </Field>
        <Field label="Closes">
          <input className="input" type="time" name="closesAt" required defaultValue="22:00" />
        </Field>
      </div>
      <PinPicker start={{ lat: 28.6139, lng: 77.209 }} />
      <SubmitButton>Add event</SubmitButton>
      <FormMessage />
    </ActionForm>
  );
}
