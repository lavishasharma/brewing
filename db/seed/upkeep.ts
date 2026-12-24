import type { Database } from "../../src/lib/db/index";
import { addDays, todayInCity } from "../../src/lib/time";
import { events } from "./samples";

/**
 * Moves the sample events and trails forward together when no sample event is
 * live any more, so a demo that has been online for months still looks alive.
 */
export async function keepSamplesCurrent(db: Database, today = todayInCity()): Promise<number> {
  const main = events[0];
  return db.transaction(async (q) => {
    const [state] = await q<{ live: boolean; starts: string | null }>(
      `select bool_or($1::text::date between starts_on and ends_on) as live,
              max(starts_on) filter (where name = $2)::text as starts
       from events where is_sample`,
      [today, main.name],
    );
    if (!state?.starts || state.live) return 0;

    // Lining up the main event puts the others where they belong: one over, one coming up.
    const wanted = Date.parse(addDays(today, main.startsIn));
    const shift = Math.round((wanted - Date.parse(state.starts)) / 86_400_000);
    if (shift <= 0) return 0;
    await q("update events set starts_on = starts_on + $1::int, ends_on = ends_on + $1::int where is_sample", [shift]);
    await q(
      `update trails set walked_on = walked_on + $1::int,
              published_at = published_at + make_interval(days => $1::int),
              updated_at = updated_at + make_interval(days => $1::int)
       where is_sample`,
      [shift],
    );
    return shift;
  });
}
