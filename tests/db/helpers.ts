import { type Database, openPglite, openPostgres } from "@/lib/db/index";
import { migrate } from "@/lib/db/migrate";

/**
 * Lays an empty PGlite database out like Supabase, where the site runs: the account
 * is not a superuser, extensions have their own schema, and the roles behind
 * Supabase's web API (anon, authenticated) are given every new table.
 */
export const likeSupabase = `
  create role host nologin createrole createdb bypassrls;
  create role anon nologin;
  create role authenticated nologin;
  grant anon, authenticated to host;
  do $$ begin execute format('alter database %I owner to host', current_database()); end $$;
  create schema extensions authorization host;
  create extension postgis with schema extensions;
  create extension pg_trgm with schema extensions;
  grant usage on schema public, extensions to anon, authenticated;
  alter default privileges for role host in schema public grant all on tables to anon, authenticated;
  alter default privileges for role host in schema public grant all on functions to anon, authenticated;
  alter default privileges for role host in schema public grant all on sequences to anon, authenticated;
  set search_path = "$user", public, extensions;
  set session authorization host;
`;

/**
 * A fresh, migrated database. Uses in-memory PGlite in Supabase's layout, or a real
 * server in the standard layout when TEST_DATABASE_URL is set. That server's public
 * schema is wiped, so point it at a throwaway database only.
 */
export async function freshDatabase(): Promise<Database> {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) {
    const db = await openPglite();
    await db.script(likeSupabase);
    await migrate(db);
    return db;
  }
  const db = await openPostgres(url);
  await db.script("drop schema public cascade; create schema public;");
  await migrate(db);
  return db;
}

export async function addUser(db: Database, handle: string, role = "user"): Promise<string> {
  const [{ id }] = await db.query<{ id: string }>(
    "insert into users (handle, display_name, role) values ($1, $1, $2) returning id",
    [handle, role],
  );
  return id;
}

export async function addPlace(
  db: Database,
  name: string,
  opts: { lat?: number; lng?: number; category?: string } = {},
): Promise<string> {
  const [{ id }] = await db.query<{ id: string }>(
    `insert into spots (kind, name, category, lat, lng, source, source_id)
     values ('place', $1, $2, $3, $4, 'osm', $1) returning id`,
    [name, opts.category ?? "cafe", opts.lat ?? 28.6, opts.lng ?? 77.2],
  );
  return id;
}
