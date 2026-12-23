import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { asUser, type Database, type Query } from "@/lib/db/index";
import { migrate } from "@/lib/db/migrate";
import { addEvent, addStall, listEvents, listStalls, similarStalls } from "@/lib/queries/events";
import { nearbySpots, searchSpots } from "@/lib/queries/spots";
import {
  addStop,
  copyTrail,
  createTrail,
  getTrail,
  listTrails,
  moveStop,
  removeStop,
  toggleSave,
  updateStop,
  updateTrail,
} from "@/lib/queries/trails";
import { addPlace, addUser, freshDatabase } from "./helpers";

let db: Database;
let asha: string;
let bilal: string;
const places: string[] = [];
const here = { lat: 28.6, lng: 77.2 };
const as = <T>(user: string | null, run: (q: Query) => Promise<T>) => asUser(user, run, db);

beforeAll(async () => {
  db = await freshDatabase();
  asha = await addUser(db, "asha");
  bilal = await addUser(db, "bilal");
  // Roughly 0 m, 110 m, 550 m and 5.5 km north.
  places.push(await addPlace(db, "Blue Tokai Coffee Roasters", { lat: 28.6 }));
  places.push(await addPlace(db, "Natraj Dahi Bhalla", { lat: 28.601, category: "quick_bite" }));
  places.push(await addPlace(db, "Cafe Turtle", { lat: 28.605 }));
  places.push(await addPlace(db, "Faraway Bar", { lat: 28.65, category: "bar" }));
});
afterAll(() => db.close());

describe("migrations", () => {
  it("run once", async () => {
    expect(await migrate(db)).toEqual([]);
  });

  it("leave nothing behind when a script fails half way", async () => {
    await expect(db.script("create table half_done (id int); select 1 / 0;")).rejects.toThrow();
    const [{ found }] = await db.query<{ found: boolean }>(
      "select to_regclass('public.half_done') is not null as found",
    );
    expect(found).toBe(false);
  });
});

describe("finding spots", () => {
  const search = (text: string, radiusM = 1000) =>
    as(null, (q) => searchSpots(q, { text, near: here, radiusM, date: "2026-12-23" }));

  it("lists the closest first and respects the radius", async () => {
    const found = await search("");
    expect(found.map((s) => s.name)).toEqual([
      "Blue Tokai Coffee Roasters",
      "Natraj Dahi Bhalla",
      "Cafe Turtle",
    ]);
    expect(found[2].distanceM).toBeGreaterThan(540);
    expect(found[2].distanceM).toBeLessThan(570);
  });

  it("matches part of a name and forgives typos", async () => {
    expect((await search("turtle")).map((s) => s.name)).toEqual(["Cafe Turtle"]);
    expect((await search("natraj dahi bhala"))[0].name).toBe("Natraj Dahi Bhalla");
  });

  it("treats wildcard characters as plain text", async () => {
    expect(await search("%")).toEqual([]);
  });

  it("filters nearby spots by category", async () => {
    const bars = await as(null, (q) =>
      nearbySpots(q, { near: here, radiusM: 9000, date: "2026-12-23", categories: ["bar"], limit: 5 }),
    );
    expect(bars.map((s) => s.name)).toEqual(["Faraway Bar"]);
  });
});

describe("editing a trail", () => {
  const names = async (id: string) =>
    (await as(asha, (q) => getTrail(q, id, asha)))!.stops.map((s) => s.spot.name);

  it("keeps stops in order through adding, moving and removing", async () => {
    const id = await as(asha, (q) =>
      createTrail(q, asha, { title: "Order", stops: places.slice(0, 3).map((spotId) => ({ spotId })) }),
    );
    const stops = (await as(asha, (q) => getTrail(q, id, asha)))!.stops;

    await as(asha, (q) => moveStop(q, stops[2].id, "up"));
    expect(await names(id)).toEqual(["Blue Tokai Coffee Roasters", "Cafe Turtle", "Natraj Dahi Bhalla"]);
    await as(asha, (q) => moveStop(q, stops[0].id, "up")); // already first
    await as(asha, (q) => removeStop(q, stops[0].id));
    expect(await names(id)).toEqual(["Cafe Turtle", "Natraj Dahi Bhalla"]);
    await as(asha, (q) => addStop(q, id, { spotId: places[3] }));
    expect(await names(id)).toEqual(["Cafe Turtle", "Natraj Dahi Bhalla", "Faraway Bar"]);
  });

  it("copies the route but not the journal", async () => {
    const id = await as(asha, (q) =>
      createTrail(q, asha, { title: "Original", stops: [{ spotId: places[0], atTime: "11:30" }] }),
    );
    const [stop] = (await as(asha, (q) => getTrail(q, id, asha)))!.stops;
    await as(asha, (q) =>
      updateStop(q, stop.id, { atTime: "11:30", items: ["flat white"], rating: 5, note: "secret", spend: 250 }),
    );
    // A private trail cannot be copied by someone else.
    expect(await as(bilal, (q) => copyTrail(q, bilal, id))).toBeNull();

    await as(asha, (q) =>
      updateTrail(q, id, { title: "Original", summary: "", areaId: null, walkedOn: "2026-12-20", visibility: "public" }),
    );
    const copyId = (await as(bilal, (q) => copyTrail(q, bilal, id)))!;
    const copy = (await as(bilal, (q) => getTrail(q, copyId, bilal)))!;
    expect(copy).toMatchObject({ visibility: "private", origin: "fork", isMine: true, walkedOn: null });
    expect(copy.forkedFrom).toEqual({ id, title: "Original" });
    expect(copy.stops[0]).toMatchObject({ atTime: "11:30", items: [], rating: null, note: "", spend: null });
    expect((await as(asha, (q) => getTrail(q, id, asha)))!.forkCount).toBe(1);
  });

  it("counts saves without letting anyone save twice", async () => {
    const id = await as(asha, (q) => createTrail(q, asha, { title: "Saveable" }));
    await as(asha, (q) =>
      updateTrail(q, id, { title: "Saveable", summary: "", areaId: null, walkedOn: null, visibility: "public" }),
    );
    const count = async () => (await as(null, (q) => getTrail(q, id, null)))!.saveCount;
    expect(await as(bilal, (q) => toggleSave(q, bilal, id))).toBe(true);
    expect(await count()).toBe(1);
    const saved = await as(bilal, (q) => listTrails(q, { savedBy: bilal }));
    expect(saved.map((t) => t.id)).toEqual([id]);
    expect(await as(bilal, (q) => toggleSave(q, bilal, id))).toBe(false);
    expect(await count()).toBe(0);
  });
});

describe("events and stalls", () => {
  it("mixes stalls into search only while the event runs, and into any trail", async () => {
    const eventId = await as(asha, (q) =>
      addEvent(q, asha, {
        name: "Test Food Fest",
        venue: "The Park",
        areaId: null,
        ...here,
        startsOn: "2026-12-20",
        endsOn: "2026-12-24",
        opensAt: "12:00",
        closesAt: "22:00",
      }),
    );
    const stall = (await as(asha, (q) =>
      addStall(q, asha, {
        eventId,
        name: "Momo Mandal",
        stallLabel: "A3",
        category: "quick_bite",
        cuisine: ["momos"],
        veg: "yes",
      }),
    ))!;

    const on = (date: string) =>
      as(null, (q) => searchSpots(q, { text: "momo", near: here, radiusM: 500, date }));
    expect((await on("2026-12-23")).map((s) => s.id)).toEqual([stall]);
    expect(await on("2026-12-25")).toEqual([]);

    // One trail, a café and a festival stall side by side.
    const id = await as(asha, (q) =>
      createTrail(q, asha, { title: "Mixed", stops: [{ spotId: places[0] }, { spotId: stall }] }),
    );
    await as(asha, (q) =>
      updateTrail(q, id, { title: "Mixed", summary: "", areaId: null, walkedOn: null, visibility: "public" }),
    );
    const touching = await as(null, (q) => listTrails(q, { eventId }));
    expect(touching).toHaveLength(1);
    expect(touching[0]).toMatchObject({ id, eventNames: ["Test Food Fest"] });
    expect(touching[0].stops.map((s) => s.kind)).toEqual(["place", "kiosk"]);
    expect((await as(null, (q) => listStalls(q, eventId)))[0].logCount).toBe(1);

    const [event] = await as(null, (q) => listEvents(q, "2026-12-23"));
    expect(event).toMatchObject({ status: "live", stallCount: 1, isVerified: false });
  });

  it("spots a likely duplicate before it is added", async () => {
    const [event] = await as(null, (q) => listEvents(q, "2026-12-23"));
    const similar = (name: string, label: string | null) =>
      as(asha, (q) => similarStalls(q, event.id, name, label));
    expect((await similar("Momos Mandal", null)).map((s) => s.name)).toEqual(["Momo Mandal"]);
    expect((await similar("Something else", "a3")).map((s) => s.name)).toEqual(["Momo Mandal"]);
    expect(await similar("Dosa Departure", "B1")).toEqual([]);
  });
});
