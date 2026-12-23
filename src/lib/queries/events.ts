import type { Category } from "../categories";
import type { Query } from "../db/index";
import { SPOT_COLUMNS, SPOT_JOINS, type Spot } from "./spots";

export type EventStatus = "live" | "upcoming" | "ended";

export type EventCard = {
  id: string;
  name: string;
  venue: string;
  areaId: string | null;
  areaName: string | null;
  lat: number;
  lng: number;
  startsOn: string;
  endsOn: string;
  opensAt: string;
  closesAt: string;
  isVerified: boolean;
  isSample: boolean;
  stallCount: number;
  status: EventStatus;
};

const EVENT_COLUMNS = `
  e.id, e.name, e.venue, e.area_id as "areaId", a.name as "areaName", e.lat, e.lng,
  e.starts_on::text as "startsOn", e.ends_on::text as "endsOn",
  to_char(e.opens_at, 'HH24:MI') as "opensAt", to_char(e.closes_at, 'HH24:MI') as "closesAt",
  e.status = 'verified' as "isVerified", e.is_sample as "isSample",
  (select count(*)::int from spots s where s.event_id = e.id) as "stallCount",
  case when $1::text::date < e.starts_on then 'upcoming'
       when $1::text::date > e.ends_on then 'ended'
       else 'live' end as status`;

/** Live events first, then the next ones, then the most recent past ones. */
export function listEvents(q: Query, today: string, limit = 30): Promise<EventCard[]> {
  return q<EventCard>(
    `select * from (select ${EVENT_COLUMNS} from events e left join areas a on a.id = e.area_id) x
     order by case status when 'live' then 0 when 'upcoming' then 1 else 2 end,
              case when status = 'ended' then null else "startsOn" end,
              "startsOn" desc
     limit $2::int`,
    [today, limit],
  );
}

export async function getEvent(q: Query, id: string, today: string): Promise<EventCard | null> {
  const [event] = await q<EventCard>(
    `select ${EVENT_COLUMNS} from events e left join areas a on a.id = e.area_id
     where e.id = $2::text::uuid`,
    [today, id],
  );
  return event ?? null;
}

export type Stall = Spot & { logCount: number };

/** Every stall at an event, most logged first. */
export function listStalls(q: Query, eventId: string): Promise<Stall[]> {
  return q<Stall>(
    `select ${SPOT_COLUMNS},
            (select count(distinct p.trail_id)::int from stops p join trails t on t.id = p.trail_id
              where p.spot_id = s.id and t.visibility = 'public') as "logCount"
     from spots s ${SPOT_JOINS}
     where s.event_id = $1::text::uuid
     order by "logCount" desc, s.stall_label nulls last, s.name`,
    [eventId],
  );
}

/** Stalls that might already be the one someone is about to add. */
export function similarStalls(q: Query, eventId: string, name: string, stallLabel: string | null) {
  return q<{ id: string; name: string; stallLabel: string | null }>(
    `select id, name, stall_label as "stallLabel" from spots
     where event_id = $1::text::uuid
       and (similarity(name, $2::text) > 0.4
            or word_similarity($2::text, name) > 0.7
            or lower(stall_label) = lower($3::text))
     order by similarity(name, $2::text) desc limit 3`,
    [eventId, name, stallLabel],
  );
}

export async function addStall(
  q: Query,
  userId: string,
  stall: {
    eventId: string;
    name: string;
    stallLabel: string | null;
    category: Category;
    cuisine: string[];
    veg: "only" | "yes" | "no" | null;
  },
): Promise<string | null> {
  await q("insert into vendors (name) values ($1) on conflict (lower(name)) do nothing", [
    stall.name,
  ]);
  const [row] = await q<{ id: string }>(
    `insert into spots (kind, name, category, cuisine, lat, lng, area_id, veg,
                        event_id, vendor_id, stall_label, created_by)
     select 'kiosk', $2, $3, array(select jsonb_array_elements_text($4::text::jsonb)),
            e.lat, e.lng, e.area_id, $5, e.id,
            (select id from vendors where lower(name) = lower($2::text)), $6, $7::text::uuid
     from events e where e.id = $1::text::uuid
     returning id`,
    [
      stall.eventId,
      stall.name,
      stall.category,
      JSON.stringify(stall.cuisine),
      stall.veg,
      stall.stallLabel,
      userId,
    ],
  );
  return row?.id ?? null;
}

export async function addEvent(
  q: Query,
  userId: string,
  event: {
    name: string;
    venue: string;
    areaId: string | null;
    lat: number;
    lng: number;
    startsOn: string;
    endsOn: string;
    opensAt: string;
    closesAt: string;
  },
): Promise<string> {
  const [{ id }] = await q<{ id: string }>(
    `insert into events (name, venue, area_id, lat, lng, starts_on, ends_on, opens_at, closes_at,
                         created_by)
     values ($1, $2, $3, $4, $5, $6::text::date, $7::text::date, $8::text::time, $9::text::time,
             $10::text::uuid)
     returning id`,
    [
      event.name,
      event.venue,
      event.areaId,
      event.lat,
      event.lng,
      event.startsOn,
      event.endsOn,
      event.opensAt,
      event.closesAt,
      userId,
    ],
  );
  return id;
}

/** Events running on a date whose grounds include a point, give or take the gate. */
export function eventsAt(q: Query, at: { lat: number; lng: number }, date: string) {
  return q<{ id: string; name: string }>(
    `select id, name from events
     where $3::text::date between starts_on and ends_on
       and st_dwithin(st_setsrid(st_makepoint(lng, lat), 4326)::geography,
                      st_setsrid(st_makepoint($2::float8, $1::float8), 4326)::geography,
                      grounds_radius_m + 150)
     order by name`,
    [at.lat, at.lng, date],
  );
}
