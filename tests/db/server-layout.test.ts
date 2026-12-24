import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { asUser, type Database, databaseUrl, openPglite, sslFor, withoutTag } from "@/lib/db/index";
import { migrate } from "@/lib/db/migrate";
import { nearbySpots, searchSpots } from "@/lib/queries/spots";
import { createTrail, getTrail } from "@/lib/queries/trails";
import { seedIfEmpty } from "../../db/seed/seed";
import { addUser, likeSupabase } from "./helpers";

describe("a server laid out like Supabase", () => {
  let db: Database;

  beforeAll(async () => {
    db = await openPglite();
    await db.script(likeSupabase);
    await migrate(db);
    await seedIfEmpty(db, "2026-12-23");
  });
  afterAll(() => db.close());

  it("really is that layout", async () => {
    const [account] = await db.query(
      `select r.rolname as name, r.rolsuper as super,
              (select extnamespace::regnamespace::text from pg_extension where extname = 'postgis') as postgis
         from pg_roles r where r.rolname = current_user`,
    );
    expect(account).toEqual({ name: "host", super: false, postgis: "extensions" });
  });

  it("lets a visitor search the map", async () => {
    const search = { near: { lat: 28.6315, lng: 77.2167 }, radiusM: 1500, date: "2026-12-23" };
    const bars = await asUser(null, (q) => nearbySpots(q, { ...search, categories: ["bar"], limit: 5 }), db);
    const named = await asUser(null, (q) => searchSpots(q, { ...search, text: "saravana" }), db);
    expect(bars.length).toBeGreaterThan(0);
    expect(named[0].name).toBe("Saravana Bhavan");
  });

  it("shows Supabase's own web API nothing", async () => {
    const asWebApi = <T>(sql: string) =>
      db.transaction(async (q) => {
        await q("set local role anon");
        return q<T>(sql);
      });
    const tables = await db.query<{ name: string }>(
      "select tablename as name from pg_tables where schemaname = 'public'",
    );
    expect(tables.length).toBeGreaterThan(10);
    for (const { name } of tables) {
      expect(await asWebApi(`select 1 from ${name} limit 1`), name).toEqual([]);
    }
    await expect(
      asWebApi("insert into users (handle, display_name, role) values ('intruder', 'Intruder', 'admin')"),
    ).rejects.toThrow("row-level security");
    await expect(asWebApi("select decide_claim(gen_random_uuid(), true)")).rejects.toThrow("Only an admin");
  });

  it("still hides a private trail from everyone else", async () => {
    const asha = await addUser(db, "asha");
    const bilal = await addUser(db, "bilal");
    const id = await asUser(asha, (q) => createTrail(q, asha, { title: "Just for me" }), db);
    expect(await asUser(asha, (q) => getTrail(q, id, asha), db)).toMatchObject({ title: "Just for me" });
    expect(await asUser(bilal, (q) => getTrail(q, id, bilal), db)).toBeNull();
  });
});

describe("the database address", () => {
  const POSTGRES_URL = "postgres://u:p@pooler.example.com:6543/postgres";

  it("comes from Vercel's integration only when running on Vercel", () => {
    expect(databaseUrl({ POSTGRES_URL, VERCEL_ENV: "production" })).toBe(POSTGRES_URL);
    // A pulled .env.local must not point local work at the live database.
    expect(databaseUrl({ POSTGRES_URL })).toBeUndefined();
    expect(databaseUrl({ POSTGRES_URL, VERCEL_ENV: "development" })).toBeUndefined();
  });

  it("prefers DATABASE_URL, and says so when a deployment has neither", () => {
    expect(databaseUrl({ DATABASE_URL: "postgres://mine", POSTGRES_URL, VERCEL_ENV: "production" })).toBe("postgres://mine");
    expect(databaseUrl({ DATABASE_URL: "" })).toBeUndefined();
    expect(() => databaseUrl({ VERCEL_ENV: "production" })).toThrow("There is no database");
  });

  it("loses the tag that Postgres would reject", () => {
    expect(withoutTag(`${POSTGRES_URL}?sslmode=require&supa=base-pooler.x`)).toBe(`${POSTGRES_URL}?sslmode=require`);
    expect(withoutTag(`${POSTGRES_URL}?supa=base-pooler.x&sslmode=require`)).toBe(`${POSTGRES_URL}?sslmode=require`);
    expect(withoutTag(`${POSTGRES_URL}?supa=base-pooler.x`)).toBe(POSTGRES_URL);
    expect(withoutTag(POSTGRES_URL)).toBe(POSTGRES_URL);
  });
});

describe("encryption", () => {
  it("is on for every server but this machine", () => {
    expect(sslFor("postgres://u:p@db.example.com:6543/postgres")).toBe("require");
    expect(sslFor("postgres://u:p@localhost.example.com/postgres")).toBe("require");
    expect(sslFor("postgres://u:p@localhost:5432/postgres")).toBeUndefined();
    expect(sslFor("postgres://127.0.0.1/postgres")).toBeUndefined();
  });

  it("follows the address when it says so", () => {
    expect(sslFor("postgres://u:p@db.example.com/postgres?sslmode=verify-full")).toBeUndefined();
  });
});
