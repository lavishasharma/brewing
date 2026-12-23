import type { Category } from "../categories";
import type { Query } from "../db/index";
import type { LatLng } from "../geo";

/** Places nearby that might already be the one someone is about to add. */
export function similarPlaces(q: Query, name: string, at: LatLng) {
  return q<{ id: string; name: string; distanceM: number }>(
    `select id, name, distance as "distanceM" from (
       select id, name, similarity(name, $1::text) as sim, word_similarity($1::text, name) as word_sim,
              round(st_distance(geog, st_setsrid(st_makepoint($3::float8, $2::float8), 4326)::geography))::int
                as distance
       from spots
       where kind = 'place'
         and st_dwithin(geog, st_setsrid(st_makepoint($3::float8, $2::float8), 4326)::geography, 400)
     ) near
     where sim > 0.35 or word_sim > 0.6
     order by sim desc limit 3`,
    [name, at.lat, at.lng],
  );
}

export async function addPlace(
  q: Query,
  userId: string,
  place: LatLng & {
    name: string;
    category: Category;
    cuisine: string[];
    veg: "only" | "yes" | "no" | null;
    address: string;
  },
): Promise<string> {
  const [{ id }] = await q<{ id: string }>(
    `insert into spots (kind, name, category, cuisine, veg, address, lat, lng, area_id, created_by)
     values ('place', $1, $2, array(select jsonb_array_elements_text($3::text::jsonb)), $4,
             nullif($5::text, ''), $6::float8, $7::float8,
             (select id from areas
               where st_dwithin(st_setsrid(st_makepoint(lng, lat), 4326)::geography,
                                st_setsrid(st_makepoint($7::float8, $6::float8), 4326)::geography,
                                radius_m * 1.5)
               order by st_distance(st_setsrid(st_makepoint(lng, lat), 4326)::geography,
                                    st_setsrid(st_makepoint($7::float8, $6::float8), 4326)::geography)
               limit 1),
             $8::text::uuid)
     returning id`,
    [
      place.name,
      place.category,
      JSON.stringify(place.cuisine),
      place.veg,
      place.address,
      place.lat,
      place.lng,
      userId,
    ],
  );
  return id;
}
