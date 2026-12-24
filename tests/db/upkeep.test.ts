import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { GET } from "@/app/api/upkeep/route";
import type { Database } from "@/lib/db/index";
import { todayInCity } from "@/lib/time";
import { seedIfEmpty } from "../../db/seed/seed";
import { keepSamplesCurrent } from "../../db/seed/upkeep";
import { addUser, freshDatabase } from "./helpers";

/** What keeps a demo alive when nobody has touched it for months. */
const SEEDED = "2026-03-10";
let db: Database;

type Dated = { name: string; day: string };
const samples = () =>
  db.query<Dated>(
    `select name, starts_on::text as day from events where is_sample
     union all select title, walked_on::text from trails where is_sample order by 1`,
  );
const others = () =>
  db.query<Dated>(
    `select name, starts_on::text as day from events where not is_sample
     union all select title, walked_on::text from trails where not is_sample order by 1`,
  );
const live = async (day: string) => {
  const [{ count }] = await db.query<{ count: number }>(
    "select count(*)::int as count from events where is_sample and $1::text::date between starts_on and ends_on",
    [day],
  );
  return count;
};
const daysApart = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / 86_400_000;

beforeAll(async () => {
  db = await freshDatabase();
  await seedIfEmpty(db, SEEDED);
  const asha = await addUser(db, "asha");
  await db.query(
    "insert into trails (user_id, title, walked_on) values ($1::text::uuid, 'A real day out', '2026-03-10')",
    [asha],
  );
  await db.query(
    `insert into events (name, venue, lat, lng, starts_on, ends_on, opens_at, closes_at)
     values ('A real festival', 'Lodhi Garden', 28.59, 77.22, '2026-03-09', '2026-03-12', '12:00', '22:00')`,
  );
  Object.assign(globalThis, { __brewingDb: Promise.resolve(db) });
});
afterAll(() => db.close());
afterEach(() => {
  delete process.env.CRON_SECRET;
});

describe("the daily upkeep", () => {
  it("leaves everything alone while a sample festival is on", async () => {
    const before = await samples();
    expect(await live(SEEDED)).toBe(1);
    expect(await keepSamplesCurrent(db, SEEDED)).toBe(0);
    expect(await samples()).toEqual(before);
  });

  it("moves all samples by the same number of days once the last festival is over", async () => {
    const day = "2026-09-01";
    const before = await samples();
    const mine = await others();
    expect(await live(day)).toBe(0);

    const moved = await keepSamplesCurrent(db, day);

    expect(moved).toBeGreaterThan(0);
    expect(await live(day)).toBe(1);
    const after = await samples();
    expect(after.map((s, i) => daysApart(before[i].day, s.day))).toEqual(before.map(() => moved));
    const [{ coming }] = await db.query<{ coming: number }>(
      "select count(*)::int as coming from events where is_sample and starts_on > $1::text::date",
      [day],
    );
    expect(coming).toBe(1);
    expect(await others()).toEqual(mine); // what people added stays where it was
    expect(await keepSamplesCurrent(db, day)).toBe(0);
  });

  it("only answers to the scheduler", async () => {
    const call = (authorization?: string) =>
      GET(new Request("http://localhost/api/upkeep", { headers: authorization ? { authorization } : {} }));

    expect((await call("Bearer undefined")).status).toBe(401); // no secret set: closed
    process.env.CRON_SECRET = "a-secret-just-for-this-test";
    expect((await call()).status).toBe(401);
    expect((await call("Bearer wrong")).status).toBe(401);

    const answer = await call("Bearer a-secret-just-for-this-test");
    expect(answer.status).toBe(200);
    expect(await live(todayInCity())).toBe(1);
  });
});
