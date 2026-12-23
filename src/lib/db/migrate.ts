import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import type { Database } from "./index";

/** Applies every file in db/migrations that has not run yet, in name order. */
export async function migrate(db: Database, dir = "db/migrations"): Promise<string[]> {
  await db.script(`
    create table if not exists schema_migrations (
      name text primary key,
      applied_at timestamptz not null default now()
    );
    alter table schema_migrations enable row level security;
  `);
  const done = new Set(
    (await db.query<{ name: string }>("select name from schema_migrations")).map((r) => r.name),
  );

  const applied: string[] = [];
  const files = (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort();
  for (const name of files) {
    if (done.has(name)) continue;
    const sql = await readFile(path.join(dir, name), "utf8");
    // Postgres runs a multi-statement script as one transaction, so the file and
    // its record commit together and a failed migration leaves no trace.
    await db.script(
      `${sql}\ninsert into schema_migrations (name) values ('${name.replaceAll("'", "''")}');`,
    );
    applied.push(name);
  }
  return applied;
}
