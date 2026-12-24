/**
 * One small interface over two databases:
 *
 *  - with an address    -> a real Postgres server (Supabase in production)
 *  - without an address -> PGlite, Postgres compiled to WebAssembly, stored in .data/
 *
 * Both run the same SQL files, so local development needs no Docker and no accounts.
 */
export type Row = Record<string, unknown>;

/** Runs one parameterised statement and returns its rows. */
export type Query = <T = Row>(text: string, params?: unknown[]) => Promise<T[]>;

export interface Database {
  query: Query;
  transaction<T>(run: (query: Query) => Promise<T>): Promise<T>;
  /** Runs a whole SQL file. Never pass user input here. */
  script(sql: string): Promise<void>;
  close(): Promise<void>;
}

export async function openPglite(dataDir?: string): Promise<Database> {
  const [{ PGlite }, { postgis }, { pg_trgm }] = await Promise.all([
    import("@electric-sql/pglite"),
    import("@electric-sql/pglite-postgis"),
    import("@electric-sql/pglite/contrib/pg_trgm"),
  ]);
  if (dataDir) {
    const { mkdir } = await import("node:fs/promises");
    await mkdir(dataDir, { recursive: true });
  }
  const pg = await PGlite.create({ dataDir, extensions: { postgis, pg_trgm } });

  return {
    query: async <T>(text: string, params: unknown[] = []) =>
      (await pg.query<T>(text, params)).rows,
    transaction: (run) =>
      pg.transaction((tx) =>
        run(async <T>(text: string, params: unknown[] = []) =>
          (await tx.query<T>(text, params)).rows,
        ),
      ),
    script: async (sql) => {
      await pg.exec(sql);
    },
    close: () => pg.close(),
  };
}

/**
 * The address of the Postgres server, if there is one. Vercel's Supabase
 * integration calls it POSTGRES_URL. That name only counts on Vercel, so a copy in
 * .env.local cannot point work on your own machine at the live database.
 */
export function databaseUrl(env: Record<string, string | undefined> = process.env) {
  if (env.DATABASE_URL) return env.DATABASE_URL;
  if (env.VERCEL_ENV !== "production" && env.VERCEL_ENV !== "preview") return undefined;
  if (env.POSTGRES_URL) return env.POSTGRES_URL;
  throw new Error("There is no database. Connect one to this Vercel project, then deploy again.");
}

/** The integration tags its address with supa=..., which Postgres rejects as an unknown setting. */
export const withoutTag = (url: string) =>
  url.replace(/([?&])supa=[^&]*&?/, "$1").replace(/[?&]$/, "");

/** Encrypts unless the server is on this machine. An sslmode in the address decides for itself. */
export const sslFor = (url: string) =>
  /[?&]sslmode=/.test(url) || /(\/\/|@)(localhost|127\.0\.0\.1|\[::1\])([:/?]|$)/.test(url)
    ? undefined
    : "require";

export async function openPostgres(url: string): Promise<Database> {
  const { default: postgres } = await import("postgres");
  const sql = postgres(withoutTag(url), {
    max: 5,
    ssl: sslFor(url),
    // Supabase's pooler lends out a server per transaction. It keeps no prepared
    // statements, and can hang when queries are sent before the last answer is back.
    prepare: false,
    max_pipeline: 1,
    // Functions sleep between visits, which can leave dead connections behind.
    idle_timeout: 20,
    query_timeout: 30,
    onnotice: () => {},
  });
  type Param = NonNullable<Parameters<typeof sql.unsafe>[1]>;

  return {
    query: async <T>(text: string, params: unknown[] = []) =>
      [...(await sql.unsafe(text, params as Param))] as T[],
    transaction: async <T>(run: (query: Query) => Promise<T>) =>
      (await sql.begin(async (tx) =>
        // Boxed, because the driver unwraps arrays returned from a transaction.
        ({
          value: await run(async <R>(text: string, params: unknown[] = []) =>
            [...(await tx.unsafe(text, params as Param))] as R[],
          ),
        }),
      )).value as T,
    script: async (text) => {
      await sql.unsafe(text);
    },
    close: () => sql.end(),
  };
}

// Next.js can load this module more than once in development. PGlite must only
// be opened once per process, so the connection lives on globalThis.
const shared = globalThis as typeof globalThis & { __brewingDb?: Promise<Database> };

async function open(): Promise<Database> {
  const url = databaseUrl();
  return url ? openPostgres(url) : openPglite(process.env.PGLITE_DIR || ".data/pglite");
}

export function getDb(): Promise<Database> {
  shared.__brewingDb ??= open().catch((err: unknown) => {
    shared.__brewingDb = undefined; // allow a retry on the next request
    throw err;
  });
  return shared.__brewingDb;
}

/**
 * Runs queries as a visitor. The database applies the access rules in
 * db/migrations/0002_access_rules.sql to everything inside `run`.
 * Pass null for someone who is not signed in.
 */
export async function asUser<T>(
  userId: string | null,
  run: (query: Query) => Promise<T>,
  db?: Database,
): Promise<T> {
  return (db ?? (await getDb())).transaction(async (query) => {
    await query("select set_config('app.user_id', $1, true)", [userId ?? ""]);
    await query("set local role brewing_app");
    return run(query);
  });
}

/**
 * Runs queries with full access. Only for work no visitor may do directly:
 * creating accounts, recording model usage and storing plans.
 */
export async function asSystem<T>(run: (query: Query) => Promise<T>, db?: Database): Promise<T> {
  return (db ?? (await getDb())).transaction(run);
}
