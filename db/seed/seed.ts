import { readFile } from "node:fs/promises";
import type { Database, Query } from "../../src/lib/db/index";
import { addDays, todayInCity } from "../../src/lib/time";
import { events, people, trails } from "./samples";

type SeedArea = {
  id: string;
  name: string;
  blurb: string;
  lat: number;
  lng: number;
  radiusM: number;
};

/** Fills an empty database with areas, real places and sample content dated around `today`. */
export async function seedIfEmpty(db: Database, today = todayInCity()): Promise<boolean> {
  const [{ count }] = await db.query<{ count: number }>("select count(*)::int as count from areas");
  if (count > 0) return false;

  const areas = JSON.parse(await readFile("db/seed/areas.json", "utf8")) as SeedArea[];
  const { places } = JSON.parse(await readFile("db/seed/places.json", "utf8")) as {
    places: unknown[];
  };

  await db.transaction(async (q) => {
    await q(
      `insert into areas (id, name, blurb, lat, lng, radius_m)
       select id, name, blurb, lat, lng, "radiusM"
       from jsonb_to_recordset($1::text::jsonb)
         as a(id text, name text, blurb text, lat float8, lng float8, "radiusM" int)`,
      [JSON.stringify(areas)],
    );
    await q(
      `insert into spots (kind, name, category, cuisine, lat, lng, address, area_id,
                          opening_hours, veg, is_chain, source, source_id)
       select 'place', name, category, array(select jsonb_array_elements_text(cuisine)),
              lat, lng, address, area, hours, veg, chain, 'osm', id
       from jsonb_to_recordset($1::text::jsonb)
         as p(id text, name text, category text, cuisine jsonb, lat float8, lng float8,
              address text, area text, hours text, veg text, chain boolean)`,
      [JSON.stringify(places)],
    );
    await seedSamples(q, today);
  });
  return true;
}

async function seedSamples(q: Query, today: string) {
  const userIds = new Map<string, string>();
  for (const person of people) {
    const [row] = await q<{ id: string }>(
      "insert into users (handle, display_name, is_sample) values ($1, $2, true) returning id",
      [person.handle, person.name],
    );
    userIds.set(person.handle, row.id);
  }

  // Finds a stop's spot by OpenStreetMap id or by "event:stall".
  const spotIds = new Map<string, string>();
  for (const row of await q<{ id: string; ref: string }>(
    "select id, source_id as ref from spots where source = 'osm'",
  )) {
    spotIds.set(row.ref, row.id);
  }

  for (const event of events) {
    const [{ id: eventId }] = await q<{ id: string }>(
      `insert into events (name, venue, area_id, lat, lng, grounds_radius_m, starts_on, ends_on,
                           opens_at, closes_at, status, is_sample)
       values ($1, $2, $3, $4, $5, $6, $7::text::date, $8::text::date,
               $9::text::time, $10::text::time, 'verified', true)
       returning id`,
      [
        event.name,
        event.venue,
        event.areaId,
        event.lat,
        event.lng,
        event.radiusM,
        addDays(today, event.startsIn),
        addDays(today, event.endsIn),
        event.opensAt,
        event.closesAt,
      ],
    );

    for (const [i, stall] of event.stalls.entries()) {
      await q(
        `insert into vendors (name, is_sample) values ($1, true) on conflict (lower(name)) do nothing`,
        [stall.vendor],
      );
      // Spread the stalls in a loose ring so they do not overlap on the map.
      const angle = (i / event.stalls.length) * 2 * Math.PI;
      const metres = 45 + (i % 3) * 20;
      const [{ id }] = await q<{ id: string }>(
        `insert into spots (kind, name, category, cuisine, lat, lng, area_id, veg, source, source_id,
                            event_id, vendor_id, stall_label)
         select 'kiosk', $1, $2, array(select jsonb_array_elements_text($3::text::jsonb)),
                $4, $5, $6, $7, 'sample', $8, $9::text::uuid, v.id, $10
         from vendors v where lower(v.name) = lower($1)
         returning id`,
        [
          stall.vendor,
          stall.category,
          JSON.stringify(stall.cuisine),
          event.lat + (metres * Math.sin(angle)) / 111_320,
          event.lng + (metres * Math.cos(angle)) / (111_320 * Math.cos((event.lat * Math.PI) / 180)),
          event.areaId,
          stall.veg,
          `${event.key}:${stall.label}`,
          eventId,
          stall.label,
        ],
      );
      spotIds.set(`${event.key}:${stall.label}`, id);
    }
  }

  for (const trail of trails) {
    const author = userIds.get(trail.by)!;
    const [{ id: trailId }] = await q<{ id: string }>(
      `insert into trails (user_id, title, summary, area_id, walked_on, visibility, is_sample,
                           created_at, updated_at, published_at)
       select $1::text::uuid, $2, $3, $4, $5::text::date, 'public', true, at, at, at
       from (select now() - make_interval(days => $6::int) as at) t
       returning id`,
      [author, trail.title, trail.summary, trail.areaId, addDays(today, -trail.daysAgo), trail.daysAgo],
    );
    for (const [position, stop] of trail.stops.entries()) {
      const spotId = spotIds.get(stop.at);
      if (!spotId) throw new Error(`Sample trail "${trail.title}" uses an unknown spot: ${stop.at}`);
      await q(
        `insert into stops (trail_id, spot_id, position, at_time, items, note, spend)
         values ($1::text::uuid, $2::text::uuid, $3, $4::text::time,
                 array(select jsonb_array_elements_text($5::text::jsonb)), $6, $7)`,
        [trailId, spotId, position, stop.time, JSON.stringify(stop.items), stop.note, stop.spend],
      );
    }
    const fans = [...userIds.values()].filter((id) => id !== author).slice(0, trail.saves);
    for (const fan of fans) {
      await q("insert into saves (user_id, trail_id) values ($1::text::uuid, $2::text::uuid)", [
        fan,
        trailId,
      ]);
    }
  }
}

/**
 * Moves the sample events and trails forward together when no sample event is
 * live any more, so a demo that has been online for months still looks alive.
 */
export async function keepSamplesCurrent(db: Database): Promise<number> {
  const today = todayInCity();
  return db.transaction(async (q) => {
    const [state] = await q<{ live: boolean; starts: string | null }>(
      `select bool_or($1::text::date between starts_on and ends_on) as live,
              max(starts_on) filter (where starts_on <= $1::text::date)::text as starts
       from events where is_sample`,
      [today],
    );
    if (!state?.starts || state.live) return 0;

    // The main sample event starts two days before "today".
    const wanted = Date.parse(addDays(today, events[0].startsIn));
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
