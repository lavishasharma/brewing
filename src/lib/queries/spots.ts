import type { Category } from "../categories";
import type { Query } from "../db/index";
import type { LatLng } from "../geo";

export type SpotEvent = {
  id: string;
  name: string;
  startsOn: string;
  endsOn: string;
  opensAt: string;
  closesAt: string;
};

export type Spot = {
  id: string;
  kind: "place" | "kiosk";
  name: string;
  category: Category;
  cuisine: string[];
  lat: number;
  lng: number;
  address: string | null;
  areaId: string | null;
  areaName: string | null;
  veg: "only" | "yes" | "no" | null;
  isChain: boolean;
  isSample: boolean;
  isClaimed: boolean;
  /** OpenStreetMap syntax. A verified owner's hours win over the map's. */
  openingHours: string | null;
  stallLabel: string | null;
  event: SpotEvent | null;
};

export type NearbySpot = Spot & { distanceM: number };

/** Details a verified owner can publish. Visitors' notes are never editable. */
export type Official = {
  hours?: string;
  instagram?: string;
  message?: string;
};

export const SPOT_COLUMNS = `
  s.id, s.kind, s.name, s.category, s.cuisine, s.lat, s.lng, s.address, s.veg,
  s.area_id as "areaId", a.name as "areaName", s.is_chain as "isChain",
  s.source = 'sample' as "isSample", s.claimed_by is not null as "isClaimed",
  coalesce(s.official->>'hours', s.opening_hours) as "openingHours",
  s.stall_label as "stallLabel",
  case when e.id is not null then jsonb_build_object(
    'id', e.id, 'name', e.name,
    'startsOn', e.starts_on::text, 'endsOn', e.ends_on::text,
    'opensAt', to_char(e.opens_at, 'HH24:MI'), 'closesAt', to_char(e.closes_at, 'HH24:MI')
  ) end as event`;

export const SPOT_JOINS = `
  left join areas a on a.id = s.area_id
  left join events e on e.id = s.event_id`;

const POINT = (lat: string, lng: string) =>
  `st_setsrid(st_makepoint(${lng}::float8, ${lat}::float8), 4326)::geography`;

/**
 * Finds spots by name, cuisine or event, forgiving typos. With no text it lists
 * what is closest. Stalls only show up on days their event is running.
 */
export function searchSpots(
  q: Query,
  opts: { text?: string; near: LatLng; radiusM: number; date: string; limit?: number },
): Promise<NearbySpot[]> {
  return q<NearbySpot>(
    `select ${SPOT_COLUMNS}, round(st_distance(s.geog, ${POINT("$1", "$2")}))::int as "distanceM"
     from spots s ${SPOT_JOINS}
     where st_dwithin(s.geog, ${POINT("$1", "$2")}, $3::float8)
       and (s.kind = 'place' or $4::text::date between e.starts_on and e.ends_on)
       and ($5::text = ''
            or strpos(lower(s.name), lower($5::text)) > 0
            or word_similarity($5::text, s.name) > 0.55
            or lower($5::text) = any(s.cuisine)
            or strpos(lower(e.name), lower($5::text)) > 0)
     order by
       case when $5::text = '' then 0
            when strpos(lower(s.name), lower($5::text)) > 0 then 0
            else 1 end,
       st_distance(s.geog, ${POINT("$1", "$2")})
     limit $6::int`,
    [
      opts.near.lat,
      opts.near.lng,
      opts.radiusM,
      opts.date,
      opts.text?.trim() ?? "",
      opts.limit ?? 12,
    ],
  );
}

/** Spots of the given kinds around a point, closest first. */
export function nearbySpots(
  q: Query,
  opts: {
    near: LatLng;
    radiusM: number;
    date: string;
    categories: readonly Category[];
    excludeId?: string;
    placesOnly?: boolean;
    limit: number;
  },
): Promise<NearbySpot[]> {
  return q<NearbySpot>(
    `select ${SPOT_COLUMNS}, round(st_distance(s.geog, ${POINT("$1", "$2")}))::int as "distanceM"
     from spots s ${SPOT_JOINS}
     where st_dwithin(s.geog, ${POINT("$1", "$2")}, $3::float8)
       and (s.kind = 'place'
            or (not $7::boolean and $4::text::date between e.starts_on and e.ends_on))
       and s.category in (select jsonb_array_elements_text($5::text::jsonb))
       and ($6::text = '' or s.id::text <> $6::text)
     order by st_distance(s.geog, ${POINT("$1", "$2")})
     limit $8::int`,
    [
      opts.near.lat,
      opts.near.lng,
      opts.radiusM,
      opts.date,
      JSON.stringify(opts.categories),
      opts.excludeId ?? "",
      opts.placesOnly ?? false,
      opts.limit,
    ],
  );
}

export type SpotDetail = Spot & {
  official: Official;
  vendorName: string | null;
  claimedByMe: boolean;
  /** How many visible trails stop here. */
  trailCount: number;
  /** Average rupees per person logged by visitors, if anyone has. */
  averageSpend: number | null;
};

export async function getSpot(
  q: Query,
  id: string,
  viewerId: string | null,
): Promise<SpotDetail | null> {
  const [spot] = await q<SpotDetail>(
    `select ${SPOT_COLUMNS}, s.official, v.name as "vendorName",
            coalesce(s.claimed_by::text = $2::text, false) as "claimedByMe",
            (select count(distinct p.trail_id)::int
               from stops p join trails t on t.id = p.trail_id
              where p.spot_id = s.id and t.visibility = 'public') as "trailCount",
            (select round(avg(p.spend))::int from stops p where p.spot_id = s.id) as "averageSpend"
     from spots s ${SPOT_JOINS} left join vendors v on v.id = s.vendor_id
     where s.id = $1::text::uuid`,
    [id, viewerId ?? ""],
  );
  return spot ?? null;
}

/** Other events where the same vendor has had a stall. */
export function vendorAppearances(q: Query, spotId: string) {
  return q<{ spotId: string; eventName: string; venue: string; startsOn: string; endsOn: string }>(
    `select s.id as "spotId", e.name as "eventName", e.venue,
            e.starts_on::text as "startsOn", e.ends_on::text as "endsOn"
     from spots s join events e on e.id = s.event_id
     where s.vendor_id = (select vendor_id from spots where id = $1::text::uuid)
       and s.id <> $1::text::uuid
     order by e.starts_on desc`,
    [spotId],
  );
}

export async function publishOfficial(q: Query, spotId: string, official: Official) {
  const rows = await q(
    "update spots set official = $2::text::jsonb where id = $1::text::uuid returning id",
    [spotId, JSON.stringify(official)],
  );
  return rows.length > 0;
}

export type Area = {
  id: string;
  name: string;
  blurb: string;
  lat: number;
  lng: number;
  radiusM: number;
};

/** Neighbourhoods by name. `withTrails` keeps only those someone has shared a trail in. */
export function listAreas(q: Query, opts: { withTrails?: boolean } = {}): Promise<Area[]> {
  return q<Area>(
    `select id, name, blurb, lat, lng, radius_m as "radiusM" from areas a
     where not $1::boolean or exists (
       select 1 from trails t where t.area_id = a.id and t.visibility = 'public')
     order by name`,
    [opts.withTrails ?? false],
  );
}
