/**
 * Pulls real cafés, restaurants, bars and sweet shops around each area in
 * db/seed/areas.json from OpenStreetMap and writes db/seed/places.json.
 *
 * The output is committed, so nobody needs to run this to use the app.
 * Run it again only to refresh the data:  npm run data:fetch
 *
 * Data © OpenStreetMap contributors, available under the Open Database License.
 */
import { readFile, writeFile } from "node:fs/promises";
import { distanceMeters } from "../src/lib/geo";

type Area = { id: string; name: string; lat: number; lng: number; radiusM: number };

type OsmElement = {
  type: "node" | "way" | "relation";
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
};

const ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
];

const CATEGORY_BY_TAG: Record<string, string> = {
  "amenity=cafe": "cafe",
  "amenity=restaurant": "restaurant",
  "amenity=fast_food": "quick_bite",
  "amenity=food_court": "quick_bite",
  "amenity=bar": "bar",
  "amenity=pub": "bar",
  "amenity=biergarten": "bar",
  "amenity=ice_cream": "dessert",
  "shop=bakery": "dessert",
  "shop=pastry": "dessert",
  "shop=confectionery": "dessert",
};

function buildQuery(areas: Area[]): string {
  const clauses = areas.flatMap((a) => {
    const around = `(around:${a.radiusM},${a.lat},${a.lng})`;
    return [
      `nwr${around}["amenity"~"^(cafe|restaurant|fast_food|food_court|bar|pub|biergarten|ice_cream)$"]["name"];`,
      `nwr${around}["shop"~"^(bakery|pastry|confectionery)$"]["name"];`,
    ];
  });
  return `[out:json][timeout:90];(${clauses.join("\n")});out center tags;`;
}

async function runQuery(query: string): Promise<OsmElement[]> {
  let lastError: unknown;
  for (const url of ENDPOINTS) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "User-Agent": "osm-seed-script/1.0",
        },
        body: new URLSearchParams({ data: query }),
        signal: AbortSignal.timeout(100_000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as { elements: OsmElement[] };
      return json.elements;
    } catch (err) {
      lastError = err;
      console.warn(`${url} failed: ${(err as Error).message}`);
    }
  }
  throw new Error("Every Overpass endpoint failed", { cause: lastError });
}

/** Prefer an English name when the main one is not in Latin script. */
function pickName(tags: Record<string, string>): string {
  const isLatin = /[A-Za-z]/.test(tags.name);
  return (isLatin ? tags.name : (tags["name:en"] ?? tags.name)).trim().replace(/\s+/g, " ");
}

function pickVeg(tags: Record<string, string>, name: string): "only" | "yes" | "no" | null {
  const veg = tags["diet:vegetarian"];
  if (veg === "only" || /pure veg/i.test(name) || tags.cuisine === "vegetarian") return "only";
  if (veg === "yes" || veg === "no") return veg;
  return null;
}

function pickAddress(tags: Record<string, string>): string | null {
  const parts = [
    [tags["addr:housenumber"], tags["addr:street"]].filter(Boolean).join(" "),
    tags["addr:place"] ?? tags["addr:suburb"] ?? tags["addr:neighbourhood"],
  ].filter(Boolean);
  return parts.length ? [...new Set(parts)].join(", ") : null;
}

async function main() {
  const areas = JSON.parse(await readFile("db/seed/areas.json", "utf8")) as Area[];
  const elements = await runQuery(buildQuery(areas));

  const seen = new Set<string>();
  const places: {
    id: string;
    name: string;
    category: string;
    cuisine: string[];
    lat: number;
    lng: number;
    hours: string | null;
    veg: "only" | "yes" | "no" | null;
    chain: boolean;
    address: string | null;
    area: string;
  }[] = [];
  for (const el of elements) {
    const tags = el.tags;
    const lat = el.lat ?? el.center?.lat;
    const lng = el.lon ?? el.center?.lon;
    if (!tags?.name || lat === undefined || lng === undefined) continue;
    if (tags.disused || tags["disused:amenity"] || tags.abandoned) continue;

    const category =
      CATEGORY_BY_TAG[`amenity=${tags.amenity}`] ?? CATEGORY_BY_TAG[`shop=${tags.shop}`];
    if (!category) continue;

    const name = pickName(tags);

    // The same place is sometimes mapped twice, as a point and as a building.
    const key = `${name.toLowerCase()}|${lat.toFixed(3)}|${lng.toFixed(3)}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const nearest = areas
      .map((a) => ({ id: a.id, d: distanceMeters(a, { lat, lng }) }))
      .sort((a, b) => a.d - b.d)[0];

    places.push({
      id: `${el.type}/${el.id}`,
      name,
      category,
      cuisine: (tags.cuisine ?? "")
        .split(";")
        .map((c) => c.trim().toLowerCase().replace(/_/g, " "))
        .filter(Boolean),
      lat: Number(lat.toFixed(6)),
      lng: Number(lng.toFixed(6)),
      hours: tags.opening_hours ?? null,
      veg: pickVeg(tags, name),
      chain: Boolean(tags["brand:wikidata"] ?? tags.brand),
      address: pickAddress(tags),
      area: nearest.id,
    });
  }

  places.sort((a, b) => a.area.localeCompare(b.area) || a.id.localeCompare(b.id));

  const file = {
    attribution: "© OpenStreetMap contributors",
    license: "Open Database License (ODbL) 1.0 - https://www.openstreetmap.org/copyright",
    fetchedAt: new Date().toISOString().slice(0, 10),
    places,
  };
  // One place per line keeps diffs readable when the data is refreshed.
  const body = places.map((p) => `    ${JSON.stringify(p)}`).join(",\n");
  const { places: _omit, ...head } = file;
  void _omit;
  const headJson = JSON.stringify(head, null, 2).replace(/\n}$/, "");
  await writeFile("db/seed/places.json", `${headJson},\n  "places": [\n${body}\n  ]\n}\n`);

  const count = (key: (p: (typeof places)[number]) => string) =>
    Object.fromEntries(
      Object.entries(Object.groupBy(places, key)).map(([k, v]) => [k, v?.length ?? 0]),
    );
  console.log(`Saved ${places.length} places`);
  console.log("By area:", count((p) => p.area));
  console.log("By category:", count((p) => p.category));
  console.log("With opening hours:", places.filter((p) => p.hours).length);
  console.log("With a vegetarian tag:", places.filter((p) => p.veg).length);
  console.log("Chains:", places.filter((p) => p.chain).length);
}

await main();
