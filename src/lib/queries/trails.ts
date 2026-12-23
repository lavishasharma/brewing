import type { Category } from "../categories";
import type { Query } from "../db/index";
import { SPOT_COLUMNS, SPOT_JOINS, type Spot } from "./spots";

export type Visibility = "private" | "unlisted" | "public";

export type TrailCard = {
  id: string;
  title: string;
  summary: string;
  areaName: string | null;
  walkedOn: string | null;
  visibility: Visibility;
  authorName: string;
  isSample: boolean;
  saveCount: number;
  forkCount: number;
  totalSpend: number | null;
  stops: { name: string; category: Category; kind: "place" | "kiosk"; lat: number; lng: number }[];
  eventNames: string[];
};

export type FeedFilter = {
  areaId?: string;
  category?: Category;
  /** Only trails with at least one festival stall. */
  withEvent?: boolean;
  eventId?: string;
  spotId?: string;
  userId?: string;
  savedBy?: string;
  sort?: "trending" | "new" | "edited";
  limit?: number;
};

/** One query behind every list of trails. */
export function listTrails(q: Query, f: FeedFilter = {}): Promise<TrailCard[]> {
  // The access rules already hide other people's private trails. Public lists
  // also leave out unlisted ones, which are only for people with the link.
  const scope = f.userId ? "t.user_id::text = $6::text" : "t.visibility = 'public' and $6::text is not null";
  const order = {
    new: "t.published_at desc nulls last",
    edited: "t.updated_at desc",
    // Saves and copies count, and lose weight as a trail gets older.
    trending: `(t.save_count + 2 * t.fork_count + 1)
      / power(greatest(extract(epoch from now() - t.published_at), 0) / 86400 + 2, 1.2) desc nulls last`,
  }[f.sort ?? "trending"];

  return q<TrailCard>(
    `select t.id, t.title, t.summary, a.name as "areaName", t.walked_on::text as "walkedOn",
            t.visibility, u.display_name as "authorName", t.is_sample as "isSample",
            t.save_count as "saveCount", t.fork_count as "forkCount",
            d.spend as "totalSpend", coalesce(d.stops, '[]') as stops,
            coalesce(d.events, '[]') as "eventNames"
     from trails t
     join users u on u.id = t.user_id
     left join areas a on a.id = t.area_id
     left join lateral (
       select sum(p.spend)::int as spend,
              jsonb_agg(jsonb_build_object('name', s.name, 'category', s.category, 'kind', s.kind,
                                           'lat', s.lat, 'lng', s.lng) order by p.position) as stops,
              jsonb_agg(distinct e.name) filter (where e.id is not null) as events
       from stops p join spots s on s.id = p.spot_id left join events e on e.id = s.event_id
       where p.trail_id = t.id
     ) d on true
     where ${scope}
       and ($1::text is null or t.area_id = $1::text)
       and ($2::text is null or exists (
             select 1 from stops p join spots s on s.id = p.spot_id
             where p.trail_id = t.id and s.category = $2::text))
       and ($3::text is null or exists (
             select 1 from stops p join spots s on s.id = p.spot_id
             where p.trail_id = t.id and s.event_id is not null
               and ($3::text = 'any' or s.event_id::text = $3::text)))
       and ($4::text is null or exists (
             select 1 from stops p where p.trail_id = t.id and p.spot_id::text = $4::text))
       and ($5::text is null or exists (
             select 1 from saves v where v.trail_id = t.id and v.user_id::text = $5::text))
     order by ${order}, t.id
     limit $7::int`,
    [
      f.areaId ?? null,
      f.category ?? null,
      f.eventId ?? (f.withEvent ? "any" : null),
      f.spotId ?? null,
      f.savedBy ?? null,
      f.userId ?? "",
      f.limit ?? 24,
    ],
  );
}

export type TrailStop = {
  id: string;
  atTime: string | null;
  items: string[];
  rating: number | null;
  note: string;
  spend: number | null;
  photoIds: string[];
  spot: Spot;
};

export type TrailDetail = {
  id: string;
  title: string;
  summary: string;
  areaId: string | null;
  areaName: string | null;
  walkedOn: string | null;
  visibility: Visibility;
  origin: "journal" | "planner" | "fork";
  isSample: boolean;
  saveCount: number;
  forkCount: number;
  authorName: string;
  isMine: boolean;
  savedByMe: boolean;
  forkedFrom: { id: string; title: string } | null;
  stops: TrailStop[];
};

export async function getTrail(
  q: Query,
  id: string,
  viewerId: string | null,
): Promise<TrailDetail | null> {
  const [trail] = await q<Omit<TrailDetail, "stops">>(
    `select t.id, t.title, t.summary, t.area_id as "areaId", a.name as "areaName",
            t.walked_on::text as "walkedOn", t.visibility, t.origin, t.is_sample as "isSample",
            t.save_count as "saveCount", t.fork_count as "forkCount",
            u.display_name as "authorName", t.user_id::text = $2::text as "isMine",
            exists (select 1 from saves v
                    where v.trail_id = t.id and v.user_id::text = $2::text) as "savedByMe",
            (select jsonb_build_object('id', f.id, 'title', f.title)
               from trails f where f.id = t.forked_from) as "forkedFrom"
     from trails t join users u on u.id = t.user_id left join areas a on a.id = t.area_id
     where t.id = $1::text::uuid`,
    [id, viewerId ?? ""],
  );
  if (!trail) return null;

  type StopRow = Spot & Omit<TrailStop, "id" | "spot"> & { stopId: string };
  const rows = await q<StopRow>(
    `select ${SPOT_COLUMNS}, p.id as "stopId", to_char(p.at_time, 'HH24:MI') as "atTime",
            p.items, p.rating, p.note, p.spend,
            array(select ph.id::text from photos ph where ph.stop_id = p.id order by ph.created_at)
              as "photoIds"
     from stops p join spots s on s.id = p.spot_id ${SPOT_JOINS}
     where p.trail_id = $1::text::uuid
     order by p.position`,
    [id],
  );
  const stops = rows.map(({ stopId, atTime, items, rating, note, spend, photoIds, ...spot }) => ({
    id: stopId,
    atTime,
    items,
    rating,
    note,
    spend,
    photoIds,
    spot,
  }));
  return { ...trail, stops };
}

export type NewStop = { spotId: string; atTime?: string | null; note?: string };

export async function createTrail(
  q: Query,
  userId: string,
  trail: {
    title: string;
    summary?: string;
    areaId?: string | null;
    walkedOn?: string | null;
    origin?: "journal" | "planner";
    stops?: NewStop[];
  },
): Promise<string> {
  const [{ id }] = await q<{ id: string }>(
    `insert into trails (user_id, title, summary, area_id, walked_on, origin)
     values ($1::text::uuid, $2, $3, $4, $5::text::date, $6) returning id`,
    [
      userId,
      trail.title,
      trail.summary ?? "",
      trail.areaId ?? null,
      trail.walkedOn ?? null,
      trail.origin ?? "journal",
    ],
  );
  for (const stop of trail.stops ?? []) await addStop(q, id, stop);
  return id;
}

/** Copies the route, not the journal: notes, ratings and photos stay with their author. */
export async function copyTrail(q: Query, userId: string, trailId: string): Promise<string | null> {
  const [copy] = await q<{ id: string }>(
    `insert into trails (user_id, title, area_id, origin, forked_from)
     select $1::text::uuid, title, area_id, 'fork', id from trails where id = $2::text::uuid
     returning id`,
    [userId, trailId],
  );
  if (!copy) return null;
  await q(
    `insert into stops (trail_id, spot_id, position, at_time)
     select $1::text::uuid, spot_id, position, at_time from stops where trail_id = $2::text::uuid`,
    [copy.id, trailId],
  );
  return copy.id;
}

export async function updateTrail(
  q: Query,
  trailId: string,
  t: {
    title: string;
    summary: string;
    areaId: string | null;
    walkedOn: string | null;
    visibility: Visibility;
  },
): Promise<boolean> {
  const rows = await q(
    `update trails
        set title = $2, summary = $3, area_id = $4, walked_on = $5::text::date, visibility = $6::text,
            updated_at = now(),
            published_at = case when $6::text = 'public' then coalesce(published_at, now())
                                else published_at end
      where id = $1::text::uuid returning id`,
    [trailId, t.title, t.summary, t.areaId, t.walkedOn, t.visibility],
  );
  return rows.length > 0;
}

export async function deleteTrail(q: Query, trailId: string): Promise<boolean> {
  return (await q("delete from trails where id = $1::text::uuid returning id", [trailId])).length > 0;
}

const touch = (q: Query, trailId: string) =>
  q("update trails set updated_at = now() where id = $1::text::uuid", [trailId]);

export async function addStop(q: Query, trailId: string, stop: NewStop): Promise<string> {
  const [{ id }] = await q<{ id: string }>(
    `insert into stops (trail_id, spot_id, position, at_time, note)
     select $1::text::uuid, $2::text::uuid, coalesce(max(position) + 1, 0), $3::text::time, $4
     from stops where trail_id = $1::text::uuid
     returning id`,
    [trailId, stop.spotId, stop.atTime ?? null, stop.note ?? ""],
  );
  await touch(q, trailId);
  return id;
}

export async function updateStop(
  q: Query,
  stopId: string,
  s: {
    atTime: string | null;
    items: string[];
    rating: number | null;
    note: string;
    spend: number | null;
  },
): Promise<boolean> {
  const [row] = await q<{ trailId: string }>(
    `update stops set at_time = $2::text::time,
            items = array(select jsonb_array_elements_text($3::text::jsonb)),
            rating = $4::int, note = $5, spend = $6::int
      where id = $1::text::uuid returning trail_id as "trailId"`,
    [stopId, s.atTime, JSON.stringify(s.items), s.rating, s.note, s.spend],
  );
  if (!row) return false;
  await touch(q, row.trailId);
  return true;
}

/** Swaps a stop with its neighbour. Does nothing at either end of the trail. */
export async function moveStop(q: Query, stopId: string, direction: "up" | "down"): Promise<void> {
  const step = direction === "up" ? -1 : 1;
  await q(
    `with me as (select trail_id, position from stops where id = $1::text::uuid),
          pair as (select s.id, 2 * me.position + $2::int - s.position as position
                   from stops s join me on s.trail_id = me.trail_id
                   where s.position in (me.position, me.position + $2::int))
     update stops set position = pair.position
     from pair where stops.id = pair.id and (select count(*) from pair) = 2`,
    [stopId, step],
  );
}

export async function removeStop(q: Query, stopId: string): Promise<boolean> {
  const [row] = await q<{ trailId: string }>(
    `delete from stops where id = $1::text::uuid returning trail_id as "trailId"`,
    [stopId],
  );
  if (!row) return false;
  await q(
    `update stops set position = n.position
     from (select id, row_number() over (order by position) - 1 as position
           from stops where trail_id = $1::text::uuid) n
     where stops.id = n.id and stops.position <> n.position`,
    [row.trailId],
  );
  await touch(q, row.trailId);
  return true;
}

/** Returns true when the trail is saved afterwards. */
export async function toggleSave(q: Query, userId: string, trailId: string): Promise<boolean> {
  const removed = await q(
    "delete from saves where user_id = $1::text::uuid and trail_id = $2::text::uuid returning trail_id",
    [userId, trailId],
  );
  if (removed.length > 0) return false;
  await q("insert into saves (user_id, trail_id) values ($1::text::uuid, $2::text::uuid)", [
    userId,
    trailId,
  ]);
  return true;
}

export async function addPhoto(
  q: Query,
  photo: { stopId: string; mime: string; bytes: Uint8Array },
): Promise<string> {
  const [{ id }] = await q<{ id: string }>(
    "insert into photos (stop_id, mime, bytes) values ($1::text::uuid, $2, $3) returning id",
    [photo.stopId, photo.mime, photo.bytes],
  );
  return id;
}

export async function getPhoto(q: Query, id: string) {
  const [photo] = await q<{ mime: string; bytes: Uint8Array }>(
    "select mime, bytes from photos where id = $1::text::uuid",
    [id],
  );
  return photo ?? null;
}

export async function removePhoto(q: Query, id: string): Promise<boolean> {
  return (await q("delete from photos where id = $1::text::uuid returning id", [id])).length > 0;
}
