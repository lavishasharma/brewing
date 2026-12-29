import { Check, TriangleAlert } from "lucide-react";
import { keepPlan } from "@/lib/actions/trails";
import { googleMapsUrl } from "@/lib/google-maps";
import type { Plan } from "@/lib/planner/plan";
import type { PlanRequest } from "@/lib/planner/request";
import { describeSpot, rupees } from "@/lib/spot-text";
import { formatClock, formatDate } from "@/lib/time";
import { ActionButton } from "./form";
import { RouteMap } from "./route-map";
import { TrailLights } from "./trail-lights";
import { TrailLine } from "./trail-line";

export function PlanResult({ plan, request }: { plan: Plan; request: PlanRequest }) {
  const { stops } = plan;
  const checks = [
    "Every stop is open while you are there",
    stops.length > 1 && `Longest walk is ${plan.longestWalk} min, your limit is ${request.maxWalk}`,
    `About ${rupees(plan.spend)} of your ${rupees(request.budget)} per person`,
    `Done by ${formatClock(stops[stops.length - 1].leave)}`,
  ].filter((text) => text !== false);

  return (
    <article>
      <p className="text-soft">{formatDate(plan.date)}</p>
      <h2 className="mt-1 text-3xl leading-tight font-extrabold tracking-tight sm:text-4xl">
        {plan.title}
      </h2>
      <p className="mt-2 text-lg">{plan.summary}</p>
      <p className="mt-2 text-sm text-soft">{madeBy(plan)}</p>
      {plan.notice && <p className="mt-2 text-sm font-medium text-warn">{plan.notice}</p>}

      <div className="mt-5">
        <ActionButton
          className="btn btn-ribbon"
          action={keepPlan.bind(null, {
            title: plan.title,
            summary: plan.summary,
            areaId: plan.areaId,
            walkedOn: plan.date,
            stops: stops.map((stop) => ({ spotId: stop.spot.id, atTime: stop.arrive })),
          })}
        >
          Keep as my trail
        </ActionButton>
      </div>

      <ul className="mt-6 grid grid-cols-1 gap-x-6 gap-y-1.5 sm:grid-cols-2">
        {checks.map((text) => (
          <li key={text} className="flex gap-2">
            <Check aria-hidden size={18} className="mt-1 shrink-0 text-good" />
            {text}
          </li>
        ))}
        {plan.cautions.map((text) => (
          <li key={text} className="flex gap-2 sm:col-span-2">
            <TriangleAlert aria-hidden size={18} className="mt-1 shrink-0 text-warn" />
            {text}
          </li>
        ))}
      </ul>

      <TrailLights>
        <RouteMap
          route
          title="Map of the plan"
          className="mt-6 h-72"
          points={stops.map(({ spot }, i) => ({
            lat: spot.lat,
            lng: spot.lng,
            category: spot.category,
            kind: spot.kind,
            label: `Stop ${i + 1}: ${spot.name}`,
            text: String(i + 1),
            href: `#stop-${i + 1}`,
          }))}
        />
        <div className="mt-8">
          <TrailLine
            stops={stops.map((stop, i) => ({
              key: `${i}-${stop.spot.id}`,
              name: stop.spot.name,
              href: `/spots/${stop.spot.id}`,
              category: stop.spot.category,
              kind: stop.spot.kind,
              lat: stop.spot.lat,
              lng: stop.spot.lng,
              time: stop.arrive,
              detail: describeSpot(stop.spot),
              mapsUrl: googleMapsUrl(stop.spot),
              body: (
                <>
                  <p className="mt-2 max-w-prose">{stop.reason}</p>
                  <p className="mt-1 text-sm text-soft">
                    Until {formatClock(stop.leave)}, about {rupees(stop.spend)}
                  </p>
                </>
              ),
            }))}
          />
        </div>
      </TrailLights>
    </article>
  );
}

function madeBy({ madeBy }: Plan): string {
  if (madeBy.planner === "basic") return "Picked by the built-in planner, without AI.";
  const how = madeBy.reused
    ? ", reused from an identical request"
    : madeBy.rounds === 2
      ? ", and corrected once after the checks"
      : "";
  return `Picked by Claude (${madeBy.model})${how}.`;
}
