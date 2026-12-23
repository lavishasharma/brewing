import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { asUser, type Database, openPglite, sslFor } from "@/lib/db/index";
import { migrate } from "@/lib/db/migrate";
import { nearbySpots, searchSpots } from "@/lib/queries/spots";
import { createTrail, getTrail } from "@/lib/queries/trails";
import { seedIfEmpty } from "../../db/seed/seed";
import { addUser } from "./helpers";

/**
 * Supabase differs from a database on your own machine in two ways: the account
 * is not a superuser, and extensions can live outside the public schema.
 */
describe("a server laid out like Supabase", () => {
  let db: Database;

  beforeAll(async () => {
    db = await openPglite();
    await db.script(`
      create role host nologin createrole createdb bypassrls;
      do $$ begin execute format('alter database %I owner to host', current_database()); end $$;
      create schema extensions authorization host;
      create extension postgis with schema extensions;
      create extension pg_trgm with schema extensions;
      set search_path = "$user", public, extensions;
      set session authorization host;
    `);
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

  it("still hides a private trail from everyone else", async () => {
    const asha = await addUser(db, "asha");
    const bilal = await addUser(db, "bilal");
    const id = await asUser(asha, (q) => createTrail(q, asha, { title: "Just for me" }), db);
    expect(await asUser(asha, (q) => getTrail(q, id, asha), db)).toMatchObject({ title: "Just for me" });
    expect(await asUser(bilal, (q) => getTrail(q, id, bilal), db)).toBeNull();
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
