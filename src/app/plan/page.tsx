import type { Metadata } from "next";
import { Suspense } from "react";
import { PageTitle } from "@/components/field";
import { Planner } from "@/components/planner";
import { aiEnabled } from "@/lib/claude";
import { listEvents } from "@/lib/queries/events";
import { listAreas } from "@/lib/queries/spots";
import { readPublic } from "@/lib/read";
import { addDays, minutesNowInCity, todayInCity } from "@/lib/time";

export const metadata: Metadata = {
  title: "Plan my day",
  description: "Say what you fancy and in what order. Get a walkable day of real places in New Delhi.",
};

export default function PlanPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 pt-10 sm:px-6">
      <PageTitle title="Plan my day">
        <p>
          Say what you want and in what order. You get a walkable day of real places, checked for
          opening hours, distance and budget.
        </p>
      </PageTitle>
      <Suspense fallback={<div className="h-screen" />}>
        <PlannerWithData />
      </Suspense>
    </div>
  );
}

async function PlannerWithData() {
  const { areas, events, firstDay } = await readPublic(async (q) => {
    const today = todayInCity();
    return {
      areas: await listAreas(q),
      events: (await listEvents(q, today)).filter((event) => event.status !== "ended"),
      // Past noon it is too late to start most days out.
      firstDay: minutesNowInCity() < 12 * 60 ? today : addDays(today, 1),
    };
  });
  return <Planner areas={areas} events={events} firstDay={firstDay} usesAi={aiEnabled()} />;
}
