import { type Database, openPglite, openPostgres } from "@/lib/db/index";
import { migrate } from "@/lib/db/migrate";

/**
 * A fresh, migrated database. Uses in-memory PGlite, or a real server when
 * TEST_DATABASE_URL is set. That server's public schema is wiped, so point it
 * at a throwaway database only.
 */
export async function freshDatabase(): Promise<Database> {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) {
    const db = await openPglite();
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
