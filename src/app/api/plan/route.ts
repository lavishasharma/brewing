import type { NextRequest } from "next/server";
import { aiEnabled } from "@/lib/claude";
import { isCrossSite, problem } from "@/lib/http";
import { LimitError } from "@/lib/limits";
import { type PlanEvent, planMyDay } from "@/lib/planner/plan";
import { type PlanRequest, planRequest, planWindow } from "@/lib/planner/request";
import { requireViewer } from "@/lib/session";
import { addDays, minutesNowInCity, todayInCity } from "@/lib/time";

/** Seconds. A plan with one correction takes two model calls. */
export const maxDuration = 120;

/** Plans a day. Replies with one JSON object per line, so the page can show progress. */
export async function POST(request: NextRequest) {
  if (isCrossSite(request)) return problem("Not allowed.", 403);
  const parsed = planRequest.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return problem(parsed.error.issues[0]?.message ?? "Check the form and try again.", 400);
  }
  const wrongDay = checkDay(parsed.data);
  if (wrongDay) return problem(wrongDay, 400);

  // Cookies can only be set before the reply starts, so the account comes first.
  const viewer = aiEnabled() ? await viewerForCap() : null;
  const events = planMyDay(parsed.data, { viewerId: viewer?.id ?? null, signal: request.signal });
  return new Response(toLines(events), {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" },
  });
}

function checkDay(request: PlanRequest): string | null {
  const today = todayInCity();
  if (request.date < today) return "That day is in the past. Pick another one.";
  if (request.date > addDays(today, 120)) return "Pick a day within the next four months.";
  if (request.date === today && planWindow(request).from < minutesNowInCity()) {
    return "That start time has already passed. Pick a later one, or another day.";
  }
  return null;
}

/** AI plans are counted per person. If no account can be opened, the free planner still works. */
async function viewerForCap() {
  try {
    return await requireViewer();
  } catch (error) {
    if (error instanceof LimitError) return null;
    throw error;
  }
}

function toLines(events: AsyncGenerator<PlanEvent>): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  let gone = false; // the visitor closed the page, so nobody is reading any more
  return new ReadableStream({
    async pull(controller) {
      const send = (event: PlanEvent) => controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      try {
        const next = await events.next();
        if (gone) return;
        if (next.done) controller.close();
        else send(next.value);
      } catch (error) {
        if (gone) return;
        console.error(error);
        send({ type: "error", text: "The planner stopped working. Please try again." });
        controller.close();
      }
    },
    async cancel() {
      gone = true;
      await events.return(undefined);
    },
  });
}
