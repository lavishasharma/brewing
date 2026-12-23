import { describe, expect, it } from "vitest";
import { CATEGORIES } from "@/lib/categories";
import { basicPlan } from "@/lib/planner/basic";
import { MAX_CANDIDATES, moodWords, pickCandidates, type PoolSpot } from "@/lib/planner/candidates";
import { checkPlan, type Draft } from "@/lib/planner/check";
import { ideasThatFit } from "@/lib/planner/relax";
import { planRequest, planWindow } from "@/lib/planner/request";
import { area, festival, request, spot, stall } from "./city";

const pool = [
  spot("Corner Cafe", "cafe", { east: 0 }),
  spot("Old Dhaba", "restaurant", { east: 300 }),
  spot("Tall Pub", "bar", { east: 600, openingHours: "Mo-Su 16:00-24:00" }),
];

/** Refs are handed out by rank, so tests look them up by name. */
function setup(changes = {}, spots: PoolSpot[] = pool) {
  const req = request(changes);
  const candidates = pickCandidates(spots, req, area);
  const ref = (name: string) => candidates.find((c) => c.spot.name === name)!.ref;
  const draft = (...stops: [name: string, arrive: string, stay: number][]): Draft => ({
    title: "t",
    summary: "s",
    stops: stops.map(([name, arrive, stay]) => ({ ref: ref(name), arrive, stay, reason: "r" })),
  });
  return { req, candidates, draft, check: (d: Draft) => checkPlan(req, candidates, d) };
}
const codes = (checked: ReturnType<typeof checkPlan>) => checked.problems.map((p) => p.code);

describe("a plan request", () => {
  it("accepts a day that ends after midnight", () => {
    const late = request({ start: "18:00", end: "00:30" });
    expect(planRequest.safeParse(late).success).toBe(true);
    expect(planWindow(late)).toEqual({ from: 1080, to: 1470 });
  });

  it.each([
    ["no stops", { wants: [] }],
    ["seven stops", { wants: Array(7).fill("cafe") }],
    ["a date that does not exist", { date: "2026-02-31x" }],
    ["half an hour", { start: "11:00", end: "11:30" }],
    ["the same start and end", { start: "11:00", end: "11:00" }],
    ["a budget of nothing", { budget: 0 }],
    ["an essay as the mood", { vibe: "x".repeat(201) }],
  ])("refuses %s", (_, changes) => {
    expect(planRequest.safeParse({ ...request(), ...changes }).success).toBe(false);
  });
});

describe("candidates", () => {
  it("leaves out what cannot work that day", () => {
    const names = pickCandidates(
      [
        ...pool,
        spot("Breakfast Only", "cafe", { openingHours: "Mo-Su 06:00-10:00" }),
        spot("Closed Wednesdays", "cafe", { openingHours: "Mo-Su 09:00-22:00; We off" }),
        spot("Steak Hall", "restaurant", { veg: "no" }),
        spot("Gelato Bar", "dessert"),
        stall("Momo Cart", "restaurant"),
      ],
      request({ diet: "vegetarian", includeEvents: false }),
      area,
    ).map((c) => c.spot.name);
    expect(names.sort()).toEqual(["Corner Cafe", "Old Dhaba", "Tall Pub"]);
  });

  it("gives a rare kind of place its share of a long list", () => {
    const crowd = Array.from({ length: 90 }, (_, i) => spot(`Restaurant ${i}`, "restaurant", { east: i }));
    const candidates = pickCandidates([...crowd, ...pool], request(), area);
    expect(candidates).toHaveLength(MAX_CANDIDATES);
    expect(candidates.map((c) => c.spot.name)).toEqual(expect.arrayContaining(["Corner Cafe", "Tall Pub"]));
    expect(new Set(candidates.map((c) => c.ref)).size).toBe(MAX_CANDIDATES);
  });

  it("puts places that match the mood first", () => {
    const spots = [
      spot("Plain Place", "restaurant"),
      spot("Seoul Food", "restaurant", { cuisine: ["korean"], east: 400 }),
      spot("Noodle Bar", "restaurant", { east: 500, loggedItems: ["kimchi ramen"] }),
    ];
    const ranked = pickCandidates(spots, request({ wants: ["restaurant"], vibe: "Korean, or kimchi!" }), area);
    expect(ranked.map((c) => c.spot.name)).toEqual(["Seoul Food", "Noodle Bar", "Plain Place"]);
    expect(ranked[0].matched).toEqual(["korean", "kimchi"]);
  });

  it("knows which kitchens serve a dish that nobody wrote down", () => {
    const spots = [
      spot("Plain Place", "restaurant"),
      spot("Carnatic Kitchen", "restaurant", { cuisine: ["south indian"], east: 500 }),
    ];
    const [first] = pickCandidates(spots, request({ wants: ["restaurant"], vibe: "crisp dosas" }), area);
    expect(first.spot.name).toBe("Carnatic Kitchen");
    expect(first.matched).toEqual(["dosa"]);
  });

  it("does not look for what the visitor ruled out", () => {
    expect(moodWords("spicy noodles, no chains or malls, quiet")).toEqual(["spicy", "noodle", "quiet"]);
  });
});

describe("checking a plan", () => {
  it("passes a good one and works out the walks", () => {
    const { check, draft } = setup();
    const checked = check(draft(["Corner Cafe", "11:00", 45], ["Old Dhaba", "12:30", 75], ["Tall Pub", "17:30", 80]));
    expect(checked.problems).toEqual([]);
    expect(checked.stops.map((s) => s.walk)).toEqual([0, 6, 6]);
  });

  it("moves times later for the walk, never earlier", () => {
    const { check, draft } = setup();
    const { stops } = check(draft(["Corner Cafe", "09:00", 45], ["Old Dhaba", "11:30", 60], ["Tall Pub", "18:00", 60]));
    expect(stops[0].arrive).toBe(660);
    expect(stops[1].arrive).toBe(715); // left at 11:45, 6 minutes away, rounded up to 11:55
  });

  it("waits for a place to open", () => {
    const { check, draft } = setup();
    const checked = check(draft(["Corner Cafe", "11:00", 45], ["Old Dhaba", "12:30", 60], ["Tall Pub", "14:00", 60]));
    expect(checked.problems).toEqual([]);
    expect(checked.stops[2].arrive).toBe(16 * 60);
  });

  it.each([
    ["count", {}, [["Corner Cafe", "11:00", 45]]],
    ["category", {}, [["Old Dhaba", "11:00", 45], ["Corner Cafe", "12:30", 45], ["Tall Pub", "17:00", 60]]],
    ["walk", { maxWalk: 5 }, [["Corner Cafe", "11:00", 45], ["Old Dhaba", "12:30", 60], ["Tall Pub", "17:00", 60]]],
    ["late", { end: "17:00" }, [["Corner Cafe", "11:00", 45], ["Old Dhaba", "12:30", 60], ["Tall Pub", "16:30", 60]]],
    ["budget", { budget: 1000 }, [["Corner Cafe", "11:00", 45], ["Old Dhaba", "12:30", 60], ["Tall Pub", "17:00", 60]]],
  ] as const)("reports a broken %s rule", (code, changes, stops) => {
    const { check, draft } = setup(changes);
    expect(codes(check(draft(...(stops as unknown as [string, string, number][]))))).toContain(code);
  });

  it("reports a stop that outlasts closing time", () => {
    const { check, draft } = setup({ wants: ["cafe"], end: "23:30" });
    expect(codes(check(draft(["Corner Cafe", "22:30", 45])))).toEqual(["closed"]);
  });

  it("reports a place used twice, and one that does not exist", () => {
    const { check, draft } = setup({ wants: ["cafe", "cafe"] });
    expect(codes(check(draft(["Corner Cafe", "11:00", 45], ["Corner Cafe", "13:00", 45])))).toEqual(["repeat"]);
    const invented = draft(["Corner Cafe", "11:00", 45], ["Corner Cafe", "13:00", 45]);
    invented.stops[1].ref = "c39";
    expect(codes(check(invented))).toEqual(["unknown"]);
  });

  it("reads 00:15 as after midnight on a late plan", () => {
    const spots = [spot("Night Bar", "bar", { openingHours: "Mo-Su 18:00-02:00" })];
    const { check, draft } = setup({ wants: ["bar"], start: "20:00", end: "01:30" }, spots);
    const checked = check(draft(["Night Bar", "00:15", 60]));
    expect(checked.problems).toEqual([]);
    expect(checked.stops[0].arrive).toBe(1455);
  });

  it("warns about hours and vegetarian food nobody has confirmed", () => {
    const spots = [spot("Mystery Cafe", "cafe", { openingHours: null })];
    const { check, draft } = setup({ wants: ["cafe"], diet: "vegetarian" }, spots);
    const { problems, cautions } = check(draft(["Mystery Cafe", "11:00", 45]));
    expect(problems).toEqual([]);
    expect(cautions).toHaveLength(2);
    expect(cautions.every((text) => text.includes("Mystery Cafe"))).toBe(true);
  });
});

describe("the basic planner", () => {
  it("mixes festival stalls with the places around them", () => {
    const spots = [...pool, stall("Momo Cart", "quick_bite", { east: 200 })];
    const { req, candidates, check } = setup({ wants: ["cafe", "quick_bite", "bar"] }, spots);
    const plan = basicPlan(req, candidates, area.name)!;
    expect(check(plan).stops.map((s) => s.candidate.spot.name)).toEqual(["Corner Cafe", "Momo Cart", "Tall Pub"]);
    expect(plan.stops[1].reason).toBe("Only here until 27 Dec.");
  });

  it("puts lunch at lunchtime and drinks in the evening when the day is long", () => {
    const { req, candidates, check } = setup();
    const { stops } = check(basicPlan(req, candidates, area.name)!);
    expect(stops[1].arrive).toBeGreaterThanOrEqual(12.5 * 60);
    expect(stops[1].arrive).toBeLessThanOrEqual(14.75 * 60);
    expect(stops[2].arrive).toBeGreaterThanOrEqual(17 * 60);
  });

  it("shortens stays rather than giving up on a tight day", () => {
    const { req, candidates, check } = setup({ wants: ["cafe", "restaurant"], start: "12:00", end: "13:35" });
    expect(check(basicPlan(req, candidates, area.name)!).problems).toEqual([]);
  });

  it("says no when the budget, the walk or the clock make it impossible", () => {
    for (const changes of [{ budget: 500 }, { maxWalk: 5 }, { end: "12:30" }]) {
      const { req, candidates } = setup(changes);
      expect(basicPlan(req, candidates, area.name)).toBeNull();
    }
  });

  it("never breaks a rule, over 300 random days", () => {
    const random = generator(7);
    const between = (a: number, b: number) => a + Math.floor(random() * (b - a + 1));
    const pick = <T,>(list: readonly T[]) => list[between(0, list.length - 1)];
    const hours = [null, "Mo-Su 08:00-20:00", "Mo-Su 12:00-15:00,19:00-23:30", "Mo-Su 17:00-01:00", "Tu-Su 10:00-22:00"];
    const spots = Array.from({ length: 120 }, (_, i) => {
      const opts = { east: between(-1500, 1500), north: between(-1500, 1500), averageSpend: pick([null, 90, 400, 1500]) };
      return i % 6 === 0
        ? stall(`Stall ${i}`, pick(CATEGORIES), opts)
        : spot(`Spot ${i}`, pick(CATEGORIES), { ...opts, openingHours: pick(hours), veg: pick(["only", "yes", "no", null]) });
    });

    let planned = 0;
    for (let day = 0; day < 300; day++) {
      const start = between(8, 20);
      const req = request({
        wants: Array.from({ length: between(1, 6) }, () => pick(CATEGORIES)),
        start: `${String(start).padStart(2, "0")}:00`,
        end: `${String((start + between(2, 10)) % 24).padStart(2, "0")}:30`,
        budget: between(3, 60) * 100,
        maxWalk: pick([10, 15, 20, 30]),
        diet: pick(["any", "vegetarian"]),
        includeEvents: random() < 0.5,
        date: pick(["2026-12-23", "2026-12-28", "2027-01-02"]),
      });
      const candidates = pickCandidates(spots, req, area);
      const plan = basicPlan(req, candidates, area.name);
      if (!plan) continue;
      planned++;
      const checked = checkPlan(req, candidates, plan);
      expect(checked.problems, JSON.stringify({ req, plan })).toEqual([]);
      // Independent of the checker: no stall outside its festival, no meat-only place for a vegetarian.
      for (const { candidate } of checked.stops) {
        if (candidate.spot.kind === "kiosk") expect(req.date <= festival.endsOn && req.includeEvents).toBe(true);
        if (req.diet === "vegetarian") expect(candidate.spot.veg).not.toBe("no");
      }
    }
    expect(planned).toBeGreaterThan(100);
  });
});

describe("ideas when nothing fits", () => {
  it("offers only changes that lead to a plan", () => {
    const tight = request({ maxWalk: 5, budget: 3000 });
    const ideas = ideasThatFit(pool, tight, area);
    expect(ideas[0]).toEqual({ label: "Allow 15-minute walks", change: { maxWalk: 15 } });
    expect(ideas.filter((idea) => idea.change.maxWalk)).toHaveLength(1);
    for (const idea of ideas) {
      const relaxed = { ...tight, ...idea.change };
      expect(basicPlan(relaxed, pickCandidates(pool, relaxed, area), area.name)).not.toBeNull();
    }
  });

  it("names a budget that is really enough", () => {
    const ideas = ideasThatFit(pool, request({ budget: 500 }), area);
    expect(ideas[0].label).toMatch(/^Raise the budget to ₹/);
  });

  it("suggests leaving out what the neighbourhood does not have", () => {
    const ideas = ideasThatFit(pool, request({ wants: ["cafe", "dessert"] }), area);
    expect(ideas.map((i) => i.change)).toEqual([{ wants: ["cafe"] }]);
  });
});

/** A small seeded random generator, so a failure can be replayed. */
function generator(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1_664_525 + 1_013_904_223) % 4_294_967_296;
    return state / 4_294_967_296;
  };
}
