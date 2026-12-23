/**
 * Scores a planner on the same fixed days.
 *
 *   npm run eval                                      the basic planner, free
 *   npm run eval -- --planner claude                  shows what a run would cost
 *   npm run eval -- --planner claude --yes            runs it (needs credentials)
 *   ... --model claude-sonnet-5-6 --effort low --only dosa,northeast
 *
 * Every run is saved in eval/results/, and eval/RESULTS.md is rebuilt from all of them.
 */
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { seedIfEmpty } from "../db/seed/seed";
import { claudeModel, costUsd, type Effort, type Usage } from "../src/lib/claude";
import { type Database, openPglite } from "../src/lib/db/index";
import { migrate } from "../src/lib/db/migrate";
import { basicPlan } from "../src/lib/planner/basic";
import { type Candidate, loadPool, pickCandidates } from "../src/lib/planner/candidates";
import { type Checked, checkPlan } from "../src/lib/planner/check";
import { claudePlan } from "../src/lib/planner/claude";
import { describeTask, SYSTEM } from "../src/lib/planner/prompt";
import type { Meter } from "../src/lib/queries/ai-calls";
import { type Area, listAreas } from "../src/lib/queries/spots";
import { toClock } from "../src/lib/time";
import { commonSense } from "./graders";
import { EVAL_DAY, type Scenario, scenarios } from "./scenarios";

type Grade = {
  name: string;
  pass: boolean;
  /** False when the shortlist held nothing that could have passed. */
  reachable: boolean;
};
type Result = {
  id: string;
  /** What the planner did, and whether that was the right thing to do. */
  outcome: "plan" | "no-fit" | "failed";
  correct: boolean;
  /** Passed every rule: 1 = first try, 2 = after one correction, null = never. */
  rounds: 1 | 2 | null;
  grades: Grade[];
  stops: string[];
  walkMin: number;
  costUsd: number;
  latencyMs: number;
  problems: string[];
};
type Run = { label: string; date: string; results: Result[] };
type Task = { scenario: Scenario; area: Area; candidates: Candidate[] };

const { values: args } = parseArgs({
  options: {
    planner: { type: "string", default: "basic" },
    model: { type: "string", default: claudeModel() },
    effort: { type: "string", default: "medium" },
    only: { type: "string" },
    yes: { type: "boolean", default: false },
  },
});
const usesClaude = args.planner === "claude";

const db = await openPglite();
await migrate(db);
await seedIfEmpty(db, EVAL_DAY);
const tasks = await prepare(db);
await db.close();

if (usesClaude && !args.yes) {
  estimate(tasks);
  process.exit(0);
}

const results: Result[] = [];
const queue = [...tasks];
await Promise.all(
  Array.from({ length: usesClaude ? 4 : 1 }, async () => {
    for (let task = queue.shift(); task; task = queue.shift()) {
      const result = await score(task);
      results.push(result);
      const notes = [...result.problems, ...result.grades.filter((g) => !g.pass).map(missed)];
      console.log(
        `${result.correct ? "ok  " : "FAIL"} ${result.id.padEnd(20)} ${result.stops.join(" > ") || result.outcome}${notes.length ? `\n       ${notes.join("\n       ")}` : ""}`,
      );
    }
  }),
);
results.sort((a, b) => order(a.id) - order(b.id));

if (args.only) {
  console.log("\nNot saved: --only runs part of the set.");
} else {
  const label = usesClaude ? `${args.model}, ${args.effort} effort` : "basic planner";
  await save({ label, date: new Date().toISOString().slice(0, 10), results });
}
console.log(`\n${summary(results)}`);
// The basic planner is the app's safety net, so CI fails when it gets one wrong.
if (!usesClaude && results.some((r) => !r.correct)) process.exitCode = 1;

async function prepare(db: Database): Promise<Task[]> {
  const only = args.only?.split(",");
  const chosen = scenarios.filter((s) => !only || only.includes(s.id));
  const areas = await listAreas(db.query);
  const tasks: Task[] = [];
  for (const scenario of chosen) {
    const area = areas.find((a) => a.id === scenario.request.areaId);
    if (!area) throw new Error(`${scenario.id}: unknown area ${scenario.request.areaId}`);
    const pool = await loadPool(db.query, area, scenario.request);
    tasks.push({ scenario, area, candidates: pickCandidates(pool, scenario.request, area) });
  }
  return tasks;
}

async function score({ scenario, area, candidates }: Task): Promise<Result> {
  const { request, id } = scenario;
  const started = Date.now();
  const usage: Usage[] = [];
  let checked: Checked | null = null;
  let title = "";
  let rounds: Result["rounds"] = null;
  let outcome: Result["outcome"];
  let problems: string[] = [];

  // The app asks the basic planner first whether a day is possible at all.
  const basic = basicPlan(request, candidates, area.name);
  if (!basic) {
    outcome = "no-fit";
  } else if (!usesClaude) {
    checked = checkPlan(request, candidates, basic);
    title = basic.title;
    problems = checked.problems.map((p) => p.text);
    outcome = problems.length === 0 ? "plan" : "failed";
    rounds = problems.length === 0 ? 1 : null;
  } else {
    const meter: Meter = async (_, call) => {
      const reply = await call();
      usage.push(reply.usage);
      if (reply.outcome !== "ok") problems.push(`${reply.outcome}: ${reply.detail}`);
      return reply;
    };
    const work = claudePlan({ request, area, candidates, meter, model: args.model, effort: args.effort as Effort });
    let turn = await work.next();
    while (!turn.done) turn = await work.next();
    if (turn.value.ok) {
      ({ checked, rounds } = turn.value);
      title = turn.value.draft.title;
      outcome = "plan";
    } else {
      outcome = "failed";
      problems.push(...turn.value.problems.map((p) => p.text));
    }
  }

  const graders = scenario.expect === "plan" ? [...scenario.mood, ...commonSense(request)] : [];
  const stops = checked?.stops ?? [];
  return {
    id,
    outcome,
    correct: outcome === scenario.expect,
    rounds,
    grades: graders.map((g) => ({
      name: g.name,
      pass: outcome === "plan" && g.pass({ title, stops }),
      reachable: g.reachable?.(candidates.map((c) => c.spot)) ?? true,
    })),
    stops: stops.map((s) => `${toClock(s.arrive)} ${s.candidate.spot.name}`),
    walkMin: stops.reduce((sum, s) => sum + s.walk, 0),
    costUsd: usage.reduce((sum, u) => sum + u.costUsd, 0),
    latencyMs: usesClaude ? usage.reduce((sum, u) => sum + u.latencyMs, 0) : Date.now() - started,
    problems,
  };
}

/** A rough guess before spending anything. Tokens are about 3.5 characters each. */
function estimate(tasks: Task[]) {
  const possible = tasks.filter(({ scenario, candidates, area }) => basicPlan(scenario.request, candidates, area.name));
  const inputTokens = possible.reduce(
    (sum, { scenario, area, candidates }) =>
      sum + (SYSTEM.length + describeTask(scenario.request, area, candidates).length) / 3.5,
    0,
  );
  const cost = (outputPerPlan: number) =>
    costUsd(args.model, {
      inputTokens,
      outputTokens: outputPerPlan * possible.length,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
    }).toFixed(2);
  console.log(
    `${possible.length} plans with ${args.model} at ${args.effort} effort would cost roughly $${cost(1500)} to $${cost(5000)}.\n` +
      "Most of that is thinking, so the real figure depends on the effort. Add --yes to run it.",
  );
}

function summary(results: Result[]): string {
  const plans = results.filter((r) => scenarios.find((s) => s.id === r.id)?.expect === "plan");
  const grades = plans.flatMap((r) => r.grades);
  const share = (part: number, whole: number) => `${part}/${whole} (${Math.round((100 * part) / whole)}%)`;
  const impossible = results.filter((r) => !plans.includes(r));
  return [
    `Passed every rule on the first try: ${share(plans.filter((r) => r.rounds === 1).length, plans.length)}`,
    `Passed after at most one correction: ${share(plans.filter((r) => r.rounds !== null).length, plans.length)}`,
    `Mood and common-sense checks: ${share(grades.filter((g) => g.pass).length, grades.length)}`,
    `Of those, possible with the places on the shortlist: ${share(grades.filter((g) => g.reachable).length, grades.length)}`,
    impossible.length > 0 && `Impossible days turned down: ${share(impossible.filter((r) => r.correct).length, impossible.length)}`,
    `Typical time: ${(median(plans.map((r) => r.latencyMs)) / 1000).toFixed(2)} s`,
    `Cost: $${results.reduce((sum, r) => sum + r.costUsd, 0).toFixed(2)}`,
  ]
    .filter(Boolean)
    .join("\n");
}

async function save(run: Run) {
  await mkdir("eval/results", { recursive: true });
  const file = `${run.label.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.json`;
  await writeFile(`eval/results/${file}`, `${JSON.stringify(run, null, 2)}\n`);

  const files = (await readdir("eval/results")).filter((name) => name.endsWith(".json")).sort();
  const runs = await Promise.all(
    files.map(async (name) => JSON.parse(await readFile(`eval/results/${name}`, "utf8")) as Run),
  );
  const mark = (r?: Result) => {
    if (!r) return "";
    if (!r.correct) return "failed";
    const misses = r.grades.filter((g) => !g.pass).map(missed);
    return misses.length === 0 ? "✓" : misses.join("; ");
  };
  await writeFile(
    "eval/RESULTS.md",
    `# Planner evaluation

${scenarios.length} fixed days in New Delhi, graded by code. Rebuilt by \`npm run eval\`; do not edit by hand.

${runs.map((r) => `## ${r.label}, ${r.date}\n\n${summary(r.results).split("\n").map((line) => `- ${line}`).join("\n")}`).join("\n\n")}

## Day by day

| Scenario | ${runs.map((r) => r.label).join(" | ")} |
| --- | ${runs.map(() => "---").join(" | ")} |
${scenarios.map((s) => `| ${s.id} | ${runs.map((run) => mark(run.results.find((r) => r.id === s.id))).join(" | ")} |`).join("\n")}
`,
  );
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
}

function missed({ name, reachable }: Grade): string {
  return `missed: ${name}${reachable ? "" : " (none on the shortlist)"}`;
}

function order(id: string): number {
  return scenarios.findIndex((s) => s.id === id);
}
