/**
 * Creates or updates the database, then fills it if it is empty.
 *
 *   npm run db:setup            safe to run any time
 *   npm run db:reset            deletes the local database first
 *
 * Uses DATABASE_URL when it is set, otherwise the local database in .data/.
 * On Vercel it runs before every production build (see vercel.json).
 */
import { rm } from "node:fs/promises";
import { seedIfEmpty } from "../db/seed/seed";
import { keepSamplesCurrent } from "../db/seed/upkeep";
import { databaseUrl, getDb } from "../src/lib/db/index";
import { migrate } from "../src/lib/db/migrate";

try {
  process.loadEnvFile(".env.local");
} catch {
  // No .env.local: the defaults are fine for local development.
}

const started = Date.now();

if (process.argv.includes("--reset")) {
  if (databaseUrl()) {
    console.error("db:reset only deletes the local database. Unset DATABASE_URL to use it.");
    process.exit(1);
  }
  await rm(process.env.PGLITE_DIR || ".data/pglite", { recursive: true, force: true });
}

const db = await getDb();
const applied = await migrate(db);
const seeded = await seedIfEmpty(db);
const shifted = seeded ? 0 : await keepSamplesCurrent(db);
await db.close();

const target = databaseUrl() ? "remote database" : "local database";
const news = [
  applied.length && `applied ${applied.join(", ")}`,
  seeded && "added Delhi places and sample trails",
  shifted && `moved sample dates forward ${shifted} days`,
].filter(Boolean);
console.log(`${target}: ${news.join("; ") || "already up to date"} (${Date.now() - started} ms)`);
