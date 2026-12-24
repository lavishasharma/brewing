"use client";

import { useEffect, useRef, useState } from "react";
import { distanceMeters } from "@/lib/geo";
import type { PlanEvent } from "@/lib/planner/plan";
import type { PlanRequest } from "@/lib/planner/request";
import type { EventCard } from "@/lib/queries/events";
import type { Area } from "@/lib/queries/spots";
import { Choice, Field } from "./field";
import { Spinner } from "./form";
import { PlanResult } from "./plan-result";
import { WantsLine } from "./wants-line";

type Preset = { name: string; request: Omit<PlanRequest, "date" | "diet"> };

const PRESETS: Preset[] = [
  {
    name: "Festival day",
    request: {
      areaId: "lodhi-colony",
      wants: ["cafe", "quick_bite", "quick_bite", "dessert", "bar"],
      start: "12:00",
      end: "21:00",
      budget: 2500,
      vibe: "festival stalls first, then somewhere to sit down",
      maxWalk: 20,
      includeEvents: true,
    },
  },
  {
    name: "Café walk",
    request: {
      areaId: "champa-gali",
      wants: ["cafe", "cafe", "restaurant"],
      start: "11:00",
      end: "17:00",
      budget: 2000,
      vibe: "independent places, no chains",
      maxWalk: 10,
      includeEvents: false,
    },
  },
  {
    name: "Pub crawl",
    request: {
      areaId: "hauz-khas-village",
      wants: ["quick_bite", "bar", "bar", "bar"],
      start: "17:30",
      end: "23:30",
      budget: 4500,
      vibe: "something to eat before the first drink",
      maxWalk: 10,
      includeEvents: false,
    },
  },
  {
    name: "Food marathon",
    request: {
      areaId: "connaught-place",
      wants: ["cafe", "quick_bite", "restaurant", "dessert", "quick_bite", "bar"],
      start: "10:00",
      end: "22:30",
      budget: 4000,
      vibe: "Delhi classics, South Indian, kebabs",
      maxWalk: 15,
      includeEvents: false,
    },
  },
];

type Outcome =
  | { phase: "idle" }
  | { phase: "working"; steps: string[] }
  | { phase: "done"; request: PlanRequest; event: Exclude<PlanEvent, { type: "step" }> };

export function Planner({
  areas,
  events,
  firstDay,
  usesAi,
}: {
  areas: Area[];
  events: EventCard[];
  /** The first day worth planning: today, or tomorrow once it is late. */
  firstDay: string;
  usesAi: boolean;
}) {
  const [request, setRequest] = useState<PlanRequest>({
    ...PRESETS[0].request,
    diet: "any",
    date: firstDay,
  });
  const [outcome, setOutcome] = useState<Outcome>({ phase: "idle" });
  const running = useRef<AbortController>(null);
  const results = useRef<HTMLDivElement>(null);
  useEffect(() => () => running.current?.abort(), []);
  useEffect(() => {
    // The button sits at the end of a long form. The answer starts further up on
    // wide screens and further down on phones.
    if (outcome.phase !== "idle") {
      results.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [outcome.phase]);

  const change = (changes: Partial<PlanRequest>) => setRequest((r) => ({ ...r, ...changes }));
  const area = areas.find((a) => a.id === request.areaId);
  const festival = events.find(
    (e) => area && request.date >= e.startsOn && request.date <= e.endsOn && distanceMeters(area, e) < 2500,
  );

  const plan = async (request: PlanRequest) => {
    running.current?.abort();
    const controller = new AbortController();
    running.current = controller;
    setOutcome({ phase: "working", steps: ["Looking for open places"] });
    try {
      for await (const event of askPlanner(request, controller.signal)) {
        if (event.type === "step") {
          setOutcome((o) => (o.phase === "working" ? { ...o, steps: [...o.steps, event.text] } : o));
        } else {
          setOutcome({ phase: "done", request, event });
          return;
        }
      }
      throw new Error("The planner stopped before it was done. Please try again.");
    } catch (error) {
      if (controller.signal.aborted) return;
      setOutcome({ phase: "done", request, event: { type: "error", text: (error as Error).message } });
    }
  };

  return (
    <div className="grid grid-cols-1 gap-10 lg:grid-cols-[24rem_minmax(0,1fr)] lg:gap-14">
      <form
        className="h-fit space-y-5"
        onSubmit={(event) => {
          event.preventDefault();
          void plan(request);
        }}
      >
        <div>
          <p className="mb-1 text-sm font-semibold">Start from</p>
          <div className="flex flex-wrap gap-2">
            {PRESETS.map((preset) => (
              <button
                key={preset.name}
                type="button"
                className="btn btn-line btn-sm"
                onClick={() => change(preset.request)}
              >
                {preset.name}
              </button>
            ))}
          </div>
        </div>
        <WantsLine wants={request.wants} onChange={(wants) => change({ wants })} />
        <Field label="Mood" hint="Cravings, company, what to avoid.">
          <textarea
            className="input min-h-18"
            maxLength={200}
            value={request.vibe}
            onChange={(e) => change({ vibe: e.target.value })}
          />
        </Field>
        <Field label="Around" hint={area?.blurb}>
          <select
            className="input"
            value={request.areaId}
            onChange={(e) => change({ areaId: e.target.value })}
          >
            {areas.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Day">
          <input
            className="input"
            type="date"
            required
            value={request.date}
            onChange={(e) => change({ date: e.target.value })}
          />
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="From">
            <input
              className="input"
              type="time"
              required
              value={request.start}
              onChange={(e) => change({ start: e.target.value })}
            />
          </Field>
          <Field label="Until">
            <input
              className="input"
              type="time"
              required
              value={request.end}
              onChange={(e) => change({ end: e.target.value })}
            />
          </Field>
          <Field label="Budget, ₹ per person">
            <input
              className="input"
              type="number"
              required
              min={100}
              max={50000}
              step={50}
              value={request.budget || ""}
              onChange={(e) => change({ budget: Number(e.target.value) })}
            />
          </Field>
          <Field label="Longest walk">
            <select
              className="input"
              value={request.maxWalk}
              onChange={(e) => change({ maxWalk: Number(e.target.value) })}
            >
              {[10, 15, 20, 30].map((minutes) => (
                <option key={minutes} value={minutes}>
                  {minutes} minutes
                </option>
              ))}
            </select>
          </Field>
        </div>
        <fieldset>
          <legend className="mb-1 text-sm font-semibold">Food</legend>
          <div className="flex gap-2">
            {(["any", "vegetarian"] as const).map((diet) => (
              <Choice
                key={diet}
                name="diet"
                label={diet === "any" ? "Anything" : "Vegetarian"}
                checked={request.diet === diet}
                onChange={() => change({ diet })}
              />
            ))}
          </div>
        </fieldset>
        <label className="flex min-h-9 items-center gap-2.5 font-medium">
          <input
            type="checkbox"
            className="size-4 accent-ink"
            checked={request.includeEvents}
            onChange={(e) => change({ includeEvents: e.target.checked })}
          />
          {festival ? `Include stalls at ${festival.name}` : "Include festival stalls"}
        </label>
        <button
          type="submit"
          className="btn btn-ribbon w-full text-lg"
          disabled={outcome.phase === "working" || request.wants.length === 0}
        >
          {outcome.phase === "working" && <Spinner />}
          Plan my day
        </button>
      </form>

      <div ref={results} className="min-w-0 scroll-mt-6">
        <p role="status" className="sr-only">
          {outcome.phase === "working" && outcome.steps.at(-1)}
          {outcome.phase === "done" && outcome.event.type === "plan" && "Your plan is ready."}
        </p>
        {outcome.phase === "idle" && <Waiting usesAi={usesAi} />}
        {outcome.phase === "working" && <Progress steps={outcome.steps} />}
        {outcome.phase === "done" && outcome.event.type === "plan" && (
          <PlanResult plan={outcome.event.plan} request={outcome.request} />
        )}
        {outcome.phase === "done" && outcome.event.type === "no-fit" && (
          <div className="rounded-xl border-[1.5px] border-lead bg-card p-6 dark:border-rule">
            <h2 className="text-2xl font-bold tracking-tight">Nothing fits yet</h2>
            <p className="mt-2">{outcome.event.text}</p>
            {outcome.event.ideas.length > 0 ? (
              <>
                <p className="mt-4 text-soft">Any one of these makes it work:</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {outcome.event.ideas.map((idea) => (
                    <button
                      key={idea.label}
                      type="button"
                      className="btn btn-line"
                      onClick={() => {
                        const relaxed = { ...outcome.request, ...idea.change };
                        setRequest(relaxed);
                        void plan(relaxed);
                      }}
                    >
                      {idea.label}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <p className="mt-4 text-soft">Try another neighbourhood, or ask for fewer stops.</p>
            )}
          </div>
        )}
        {outcome.phase === "done" && outcome.event.type === "error" && (
          <p role="alert" className="rounded-xl border border-bad bg-card p-6 font-medium text-bad">
            {outcome.event.text}
          </p>
        )}
      </div>
    </div>
  );
}

function Waiting({ usesAi }: { usesAi: boolean }) {
  return (
    <div className="cloth cloth-sky rounded-xl border border-dashed border-soft px-6 py-16 text-center">
      <p className="font-display text-2xl font-bold">Your day shows up here.</p>
      <p className="mx-auto mt-2 max-w-md">
        {usesAi
          ? "Claude picks from a shortlist of real places. Code then checks every stop, and sends the plan back if one does not work."
          : "The AI planner is switched off on this copy of the site, so the built-in one picks. It is free and has to pass the same checks."}
      </p>
    </div>
  );
}

function Progress({ steps }: { steps: string[] }) {
  return (
    <ol className="cloth cloth-sky rounded-xl border-[1.5px] border-lead p-6 dark:border-rule">
      {steps.map((step, i) => {
        const isLast = i === steps.length - 1;
        return (
          <li key={i} className="relative flex items-center gap-4 pb-5 last:pb-0">
            {!isLast && (
              <span aria-hidden className="absolute top-3 left-2.5 h-full w-2 -translate-x-1/2 border-x-[1.5px] border-lead bg-gilt" />
            )}
            <span
              aria-hidden
              className={`relative size-5 shrink-0 rounded-full border-2 border-lead ${isLast ? "animate-pulse bg-card" : "bg-gilt"}`}
            />
            <span className={isLast ? "font-semibold" : ""}>{step}</span>
          </li>
        );
      })}
    </ol>
  );
}

/** Posts the request and reads the reply line by line as it arrives. */
async function* askPlanner(request: PlanRequest, signal: AbortSignal): AsyncGenerator<PlanEvent> {
  const response = await fetch("/api/plan", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request),
    signal,
  }).catch((error: unknown) => {
    if (signal.aborted) throw error;
    throw new Error("You seem to be offline. Try again in a moment.");
  });
  if (!response.ok || !response.body) {
    const body = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error ?? "The planner did not answer. Please try again.");
  }
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let rest = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    const lines = (rest + value).split("\n");
    rest = lines.pop() ?? "";
    for (const line of lines) if (line) yield JSON.parse(line) as PlanEvent;
  }
}
