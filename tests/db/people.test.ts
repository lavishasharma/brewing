import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { asUser, type Database, type Query } from "@/lib/db/index";
import { LimitError } from "@/lib/limits";
import { addPlace as addPlaceAs, similarPlaces } from "@/lib/queries/add-spot";
import { bookCall, type Cap } from "@/lib/queries/ai-calls";
import { addClaim } from "@/lib/queries/claims";
import {
  addPhoto,
  copyTrail,
  createTrail,
  getTrail,
  toggleSave,
  updateTrail,
} from "@/lib/queries/trails";
import { addPlace, addUser, freshDatabase } from "./helpers";

let db: Database;
const as = <T>(user: string | null, run: (q: Query) => Promise<T>) => asUser(user, run, db);
const count = async (table: string, where: string, value: string) => {
  const [row] = await db.query<{ n: number }>(
    `select count(*)::int as n from ${table} where ${where} = $1::text::uuid`,
    [value],
  );
  return row.n;
};

beforeAll(async () => {
  db = await freshDatabase();
  await db.query(
    `insert into areas (id, name, blurb, lat, lng, radius_m)
     values ('near', 'Near', '', 28.6, 77.2, 600), ('far', 'Far', '', 28.7, 77.3, 600)`,
  );
});
afterAll(() => db.close());

async function publicTrail(owner: string, spotId: string, title: string) {
  return as(owner, async (q) => {
    const id = await createTrail(q, owner, {
      title,
      summary: "",
      areaId: "near",
      walkedOn: "2026-12-20",
      origin: "journal",
      stops: [{ spotId, atTime: "12:00", note: "" }],
    });
    await updateTrail(q, id, { title, summary: "", areaId: "near", walkedOn: "2026-12-20", visibility: "public" });
    return id;
  });
}

describe("deleting an account", () => {
  it("takes everything personal with it and leaves what others rely on", async () => {
    const asha = await addUser(db, "asha");
    const bilal = await addUser(db, "bilal");
    const cafe = await as(asha, (q) =>
      addPlaceAs(q, asha, {
        name: "Terrace Tea",
        category: "cafe",
        cuisine: ["tea"],
        veg: "yes",
        address: "",
        lat: 28.6005,
        lng: 77.2,
      }),
    );
    const mine = await publicTrail(asha, cafe, "Asha’s walk");
    const theirs = await publicTrail(bilal, cafe, "Bilal’s walk");
    const stop = (await as(asha, (q) => getTrail(q, mine, asha)))!.stops[0];
    await as(asha, async (q) => {
      await addPhoto(q, { stopId: stop.id, mime: "image/jpeg", bytes: new Uint8Array([0xff, 0xd8, 0xff]) });
      await toggleSave(q, asha, theirs);
      await addClaim(q, asha, cafe, "I run it with my sister.");
    });
    const copy = await as(bilal, (q) => copyTrail(q, bilal, mine));

    // Someone else cannot do it for them.
    await as(bilal, (q) => q("delete from users where id = $1::text::uuid", [asha]));
    expect(await count("users", "id", asha)).toBe(1);

    await as(asha, (q) => q("delete from users where id = $1::text::uuid", [asha]));
    expect(await count("users", "id", asha)).toBe(0);
    expect(await count("trails", "user_id", asha)).toBe(0);
    expect(await count("photos", "stop_id", stop.id)).toBe(0);
    expect(await count("saves", "user_id", asha)).toBe(0);
    expect(await count("claims", "user_id", asha)).toBe(0);

    const kept = await as(bilal, (q) => getTrail(q, copy!, bilal));
    expect(kept?.stops.map((s) => s.spot.name)).toEqual(["Terrace Tea"]);
    const [place] = await db.query<{ created_by: string | null }>(
      "select created_by from spots where id = $1::text::uuid",
      [cafe],
    );
    expect(place.created_by).toBeNull();
  });
});

describe("taking a trail off the public page", () => {
  it("is for admins only", async () => {
    const author = await addUser(db, "author");
    const passerBy = await addUser(db, "passer-by");
    const admin = await addUser(db, "admin", "admin");
    const trail = await publicTrail(author, await addPlace(db, "Some Bar"), "Public");
    const unpublish = (user: string) => as(user, (q) => q("select unpublish_trail($1::text::uuid)", [trail]));

    await expect(unpublish(passerBy)).rejects.toThrow("Only an admin");
    expect(await as(null, (q) => getTrail(q, trail, null))).not.toBeNull();

    await unpublish(admin);
    expect(await as(null, (q) => getTrail(q, trail, null))).toBeNull();
    // Its author keeps it.
    expect((await as(author, (q) => getTrail(q, trail, author)))?.visibility).toBe("private");
  });
});

describe("adding a place", () => {
  it("puts it in the neighbourhood around the pin, if there is one", async () => {
    const user = await addUser(db, "adder");
    const areaAt = async (name: string, lat: number, lng: number) => {
      const id = await as(user, (q) =>
        addPlaceAs(q, user, { name, category: "cafe", cuisine: [], veg: null, address: "", lat, lng }),
      );
      const [row] = await db.query<{ area_id: string | null }>(
        "select area_id from spots where id = $1::text::uuid",
        [id],
      );
      return row.area_id;
    };
    expect(await areaAt("In the middle", 28.601, 77.201)).toBe("near");
    expect(await areaAt("Nowhere special", 28.65, 77.25)).toBeNull();
  });

  it("notices one that is already there, but not a namesake across town", async () => {
    await addPlace(db, "Indian Coffee House", { lat: 28.62, lng: 77.21 });
    const like = (name: string, lat: number) =>
      as(null, (q) => similarPlaces(q, name, { lat, lng: 77.21 })).then((rows) => rows.map((r) => r.name));
    expect(await like("indian cofee house", 28.6205)).toEqual(["Indian Coffee House"]);
    expect(await like("Indian Coffee House", 28.66)).toEqual([]);
    expect(await like("Wok in the Clouds", 28.6205)).toEqual([]);
  });
});

describe("caps on AI calls", () => {
  const cap: Cap = { purpose: "planner", perPerson: 3, siteWide: 5, what: "AI plans" };
  const book = (userId: string, purpose: Cap["purpose"] = "planner") =>
    db.transaction((q) => bookCall(q, { userId, purpose, model: "claude-opus-5-6" }, cap));

  it("hold when requests arrive all at once", async () => {
    const eager = await addUser(db, "eager");
    const results = await Promise.allSettled(Array.from({ length: 10 }, () => book(eager)));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(3);
    const refused = results.find((r) => r.status === "rejected");
    expect(refused?.reason).toBeInstanceOf(LimitError);
    expect(refused?.reason.message).toBe("You have used your 3 AI plans for today.");
  });

  it("let a correction through, since its plan was already counted", async () => {
    await expect(book(await addUser(db, "corrected"), "planner-repair")).resolves.toBeTruthy();
  });

  it("cover the whole site, not just one person", async () => {
    const [a, b] = [await addUser(db, "guest-a"), await addUser(db, "guest-b")];
    await book(a);
    await book(a);
    await expect(book(b)).rejects.toThrow("This demo has used all its AI plans for today.");
  });

  it("start again the next day", async () => {
    await db.query("update ai_calls set created_at = now() - interval '25 hours'");
    await expect(book(await addUser(db, "tomorrow"))).resolves.toBeTruthy();
  });
});
