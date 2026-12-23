# 2. Access rules live in the database, and one set of SQL runs everywhere

**Context.** Trails are private until shared. A single forgotten `where user_id = …` would leak someone's journal. The project should also start with one command, without Docker or accounts.

**Decision.** Every query on behalf of a visitor runs in a transaction as the restricted role `brewing_app`, with the visitor's id in a transaction-local setting. Row-level security policies and column grants decide what comes back ([0002_access_rules.sql](../../db/migrations/0002_access_rules.sql)). Local development and tests use PGlite, which is Postgres compiled to WebAssembly and includes PostGIS. Production uses a normal Postgres server.

**Consequences.**

- Forgetting a condition returns nothing instead of someone else's data. Tests prove it with queries that forget on purpose.
- People cannot change protected columns such as their role or a listing's owner, whatever the application code does.
- Approving a claim is a database function that checks for an admin itself.
- PGlite allows one process at a time, so the dev server has to stop before a reset. CI also runs the database tests on a real server, because PGlite is not proof for one.
- Two drivers disagree on small things such as arrays and dates, so queries pass JSON text and cast it.
