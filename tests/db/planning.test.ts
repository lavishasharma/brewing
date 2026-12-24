import { NextRequest } from "next/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/plan/route";
import type { Database } from "@/lib/db/index";
import { LIMITS } from "@/lib/limits";
import { type Plan, type PlanEvent, planMyDay } from "@/lib/planner/plan";
import type { PlanRequest } from "@/lib/planner/request";
import { addDays, todayInCity } from "@/lib/time";
import { seedIfEmpty } from "../../db/seed/seed";
import { type Answer, planFrom, reply, type Sent, startFakeClaude } from "../fake-claude";
import { addUser, freshDatabase } from "./helpers";

/** The whole planner on the real Delhi data, with a stand-in for Claude. */
const DAY = "2026-12-23";
const festivalDay: PlanRequest = {
  areaId: "lodhi-colony",
  date: DAY,
  start: "12:00",
  end: "21:00",
  budget: 2500,
  diet: "any",
  wants: ["cafe", "quick_bite", "dessert"],
  vibe: "",
  maxWalk: 20,
  includeEvents: true,
};

let db: Database;
let claude: Awaited<ReturnType<typeof startFakeClaude>>;
let answer: (sent: Sent) => Answer;
let people = 0;

beforeAll(async () => {
  db = await freshDatabase();
  await seedIfEmpty(db, DAY);
  // What getDb() hands out to the rest of the app.
  Object.assign(globalThis, { __brewingDb: Promise.resolve(db) });
  claude = await startFakeClaude((sent) => answer(sent));
  process.env.ANTHROPIC_BASE_URL = claude.url;
  process.env.ANTHROPIC_API_KEY = "test-key";
});
afterAll(async () => {
  claude.close();
  await db.close();
});
beforeEach(() => {
  process.env.AI_FEATURES = "on";
  answer = (sent) => reply(planFrom(sent));
  claude.sent.length = 0;
});

async function planFor(request: Partial<PlanRequest>, viewerId: string | null) {
  const events: PlanEvent[] = [];
  for await (const event of planMyDay({ ...festivalDay, ...request }, { viewerId })) events.push(event);
  return events.at(-1)!;
}
async function planned(request: Partial<PlanRequest>, viewerId: string | null): Promise<Plan> {
  const last = await planFor(request, viewerId);
  if (last.type !== "plan") throw new Error(`expected a plan, got ${JSON.stringify(last)}`);
  return last.plan;
}
const someone = () => addUser(db, `visitor-${++people}`);

describe("planning a day", () => {
  it("lets Claude choose, writes down the cost, and pays only once for the same day", async () => {
    const viewer = await someone();
    const first = await planned({}, viewer);
    expect(first.madeBy).toEqual({ planner: "claude", model: "claude-opus-5-6", rounds: 1, reused: false });
    expect(first.stops.map((stop) => stop.spot.category)).toEqual(festivalDay.wants);
    expect(first.stops.some((stop) => stop.spot.kind === "kiosk")).toBe(true);

    const [call] = await db.query(
      `select purpose, outcome, input_tokens, output_tokens, cost_usd::float8 as cost
       from ai_calls where user_id = $1::text::uuid`,
      [viewer],
    );
    expect(call).toEqual({ purpose: "planner", outcome: "ok", input_tokens: 2000, output_tokens: 500, cost: 0.018 });

    const again = await planned({}, await someone());
    expect(again.madeBy).toMatchObject({ planner: "claude", reused: true });
    expect(again.stops).toEqual(first.stops);
    expect(claude.sent).toHaveLength(1);
  });

  it("does not reuse a plan once one of its places has changed its hours", async () => {
    const request = { vibe: "about to change", includeEvents: false };
    const [stop] = (await planned(request, await someone())).stops;
    await db.query("update spots set opening_hours = 'Mo-Su 05:00-06:00' where id = $1::text::uuid", [
      stop.spot.id,
    ]);
    const next = await planned(request, await someone());
    expect(next.madeBy).toMatchObject({ planner: "claude", reused: false });
    expect(next.stops[0].spot.id).not.toBe(stop.spot.id);
  });

  it("never pays for a day that cannot work, and says what would help", async () => {
    const last = await planFor({ budget: 200 }, await someone());
    expect(last).toMatchObject({ type: "no-fit" });
    expect(last.type === "no-fit" && last.ideas.length).toBeGreaterThan(0);
    expect(claude.sent).toHaveLength(0);
  });

  it("falls back to the built-in planner when Claude fails", async () => {
    answer = () => ({ status: 401, body: { type: "error", error: { type: "authentication_error", message: "no" } } });
    const plan = await planned({ vibe: "fails" }, await someone());
    expect(plan.madeBy).toEqual({ planner: "basic" });
    expect(plan.notice).toContain("Claude could not answer this time");
  });

  it("falls back when Claude keeps breaking a rule", async () => {
    answer = (sent) => {
      const plan = planFrom(sent);
      return reply({ ...plan, stops: plan.stops.slice(0, 1) });
    };
    const plan = await planned({ vibe: "stubborn" }, await someone());
    expect(plan.madeBy).toEqual({ planner: "basic" });
    expect(plan.notice).toContain("still broke a rule");
    expect(claude.sent).toHaveLength(2);
  });

  it("falls back when someone has used up their plans", async () => {
    const viewer = await someone();
    for (let i = 0; i < LIMITS.plansPerPersonPerDay; i++) await planned({ vibe: `mood ${i}` }, viewer);
    const plan = await planned({ vibe: "one more" }, viewer);
    expect(plan.madeBy).toEqual({ planner: "basic" });
    expect(plan.notice).toContain("You have used your 5 AI plans for today.");
  });

  it("needs neither AI nor an account", async () => {
    process.env.AI_FEATURES = "off";
    const plan = await planned({ vibe: "free" }, null);
    expect(plan.madeBy).toEqual({ planner: "basic" });
    expect(plan.notice).toBeUndefined();
    expect(claude.sent).toHaveLength(0);
  });

  it("stops quietly when the visitor leaves half way", async () => {
    process.env.AI_FEATURES = "off";
    const complaints = vi.spyOn(console, "error").mockImplementation(() => {});
    const body = JSON.stringify({ ...festivalDay, date: addDays(todayInCity(), 1) });
    const response = await POST(new NextRequest("http://localhost/api/plan", { method: "POST", body }));
    expect(response.status).toBe(200);

    await response.body!.cancel(); // closes the page while the shortlist is still loading
    await new Promise((done) => setTimeout(done, 500));
    expect(complaints).not.toHaveBeenCalled();
    complaints.mockRestore();
  });

  it("knows only the neighbourhoods on the list", async () => {
    expect(await planFor({ areaId: "atlantis" }, null)).toMatchObject({ type: "error" });
  });
});
