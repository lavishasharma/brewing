import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { asUser, type Database, type Query } from "@/lib/db/index";
import { addClaim, decideClaim, listPendingClaims } from "@/lib/queries/claims";
import { getSpot, publishOfficial } from "@/lib/queries/spots";
import {
  addPhoto,
  addStop,
  createTrail,
  deleteTrail,
  getPhoto,
  getTrail,
  listTrails,
  updateTrail,
  type Visibility,
} from "@/lib/queries/trails";
import { addPlace, addUser, freshDatabase } from "./helpers";

let db: Database;
let asha: string;
let bilal: string;
let admin: string;
let cafe: string;

const as = <T>(user: string | null, run: (q: Query) => Promise<T>) => asUser(user, run, db);

async function trailBy(user: string, visibility: Visibility) {
  return as(user, async (q) => {
    const id = await createTrail(q, user, { title: `${visibility} trail` });
    const stopId = await addStop(q, id, { spotId: cafe, note: "my note" });
    await updateTrail(q, id, {
      title: `${visibility} trail`,
      summary: "",
      areaId: null,
      walkedOn: null,
      visibility,
    });
    return { id, stopId };
  });
}

beforeAll(async () => {
  db = await freshDatabase();
  asha = await addUser(db, "asha");
  bilal = await addUser(db, "bilal");
  admin = await addUser(db, "the-admin", "admin");
  cafe = await addPlace(db, "Test Café");
});
afterAll(() => db.close());

describe("private trails", () => {
  it("are visible to their author only", async () => {
    const { id } = await trailBy(asha, "private");
    expect((await as(asha, (q) => getTrail(q, id, asha)))?.stops).toHaveLength(1);
    expect(await as(bilal, (q) => getTrail(q, id, bilal))).toBeNull();
    expect(await as(null, (q) => getTrail(q, id, null))).toBeNull();
  });

  it("hide their stops and photos too, even from a query that forgets to check", async () => {
    const { stopId } = await trailBy(asha, "private");
    const photo = await as(asha, (q) =>
      addPhoto(q, { stopId, mime: "image/png", bytes: new Uint8Array([1, 2, 3]) }),
    );
    expect(await as(asha, (q) => getPhoto(q, photo))).not.toBeNull();
    expect(await as(bilal, (q) => getPhoto(q, photo))).toBeNull();
    const leaked = await as(bilal, (q) => q("select id from stops where id = $1::text::uuid", [stopId]));
    expect(leaked).toEqual([]);
  });
});

describe("shared trails", () => {
  it("lets anyone open an unlisted trail but never lists it", async () => {
    const { id } = await trailBy(asha, "unlisted");
    expect(await as(null, (q) => getTrail(q, id, null))).not.toBeNull();
    const feed = await as(null, (q) => listTrails(q));
    expect(feed.map((t) => t.id)).not.toContain(id);
  });

  it("lists public trails for everyone", async () => {
    const { id } = await trailBy(asha, "public");
    const feed = await as(null, (q) => listTrails(q));
    expect(feed.map((t) => t.id)).toContain(id);
  });

  it("cannot be edited or deleted by someone else", async () => {
    const { id, stopId } = await trailBy(asha, "public");
    const edit = { title: "hacked", summary: "", areaId: null, walkedOn: null, visibility: "private" as const };
    expect(await as(bilal, (q) => updateTrail(q, id, edit))).toBe(false);
    expect(await as(bilal, (q) => deleteTrail(q, id))).toBe(false);
    await expect(as(bilal, (q) => addStop(q, id, { spotId: cafe }))).rejects.toThrow(/row-level security/);
    const changed = await as(bilal, (q) =>
      q("update stops set note = 'hacked' where id = $1::text::uuid returning id", [stopId]),
    );
    expect(changed).toEqual([]);
    expect((await as(null, (q) => getTrail(q, id, null)))?.title).toBe("public trail");
  });
});

describe("writes on someone else's behalf", () => {
  it("rejects a trail created under another user's name", async () => {
    await expect(as(bilal, (q) => createTrail(q, asha, { title: "forged" }))).rejects.toThrow(
      /row-level security/,
    );
  });

  it("does not let people change protected columns on their own rows", async () => {
    const { id } = await trailBy(asha, "public");
    for (const sql of [
      `update trails set save_count = 9999 where id = '${id}'`,
      `update trails set user_id = '${bilal}' where id = '${id}'`,
      `update users set role = 'admin' where id = '${asha}'`,
      `update spots set name = 'Mine now' where id = '${cafe}'`,
    ]) {
      await expect(as(asha, (q) => q(sql)), sql).rejects.toThrow(/permission denied/);
    }
  });

  it("keeps model usage logs away from visitors", async () => {
    await expect(as(asha, (q) => q("select * from ai_calls"))).rejects.toThrow(/permission denied/);
  });
});

describe("claiming a place", () => {
  it("goes through an admin, and only then unlocks official details", async () => {
    const spot = await addPlace(db, "Corner Dhaba");
    const publish = (user: string) =>
      as(user, (q) => publishOfficial(q, spot, { hours: "Mo-Su 09:00-21:00" }));

    expect(await publish(asha)).toBe(false);
    await as(asha, (q) => addClaim(q, asha, spot, "I run the place, see our website"));
    await as(bilal, (q) => addClaim(q, bilal, spot, "No, I run the place, honest"));

    // Claimants see their own claim. Only the admin sees the queue.
    expect(await as(asha, (q) => q("select id from claims"))).toHaveLength(1);
    expect(await as(asha, (q) => listPendingClaims(q, asha))).toEqual([]);
    const queue = await as(admin, (q) => listPendingClaims(q, admin));
    expect(queue).toHaveLength(2);

    const ashas = queue.find((c) => c.claimant.includes("asha"))!;
    await expect(as(asha, (q) => decideClaim(q, ashas.id, true))).rejects.toThrow(/Only an admin/);
    await as(admin, (q) => decideClaim(q, ashas.id, true));

    // Approving one claim closes the competing one.
    expect(await as(admin, (q) => listPendingClaims(q, admin))).toEqual([]);
    expect(await publish(bilal)).toBe(false);
    expect(await publish(asha)).toBe(true);
    const seen = await as(null, (q) => getSpot(q, spot, null));
    expect(seen).toMatchObject({ isClaimed: true, openingHours: "Mo-Su 09:00-21:00" });
  });

  it("cannot be skipped by setting the owner directly", async () => {
    await expect(
      as(asha, (q) => q(`update spots set claimed_by = '${asha}' where id = '${cafe}'`)),
    ).rejects.toThrow(/permission denied/);
  });
});

describe("every table", () => {
  it("has row level security switched on, so a new one cannot be forgotten", async () => {
    const open = await db.query<{ name: string }>(
      `select c.relname as name from pg_class c
       where c.relkind = 'r' and c.relnamespace = 'public'::regnamespace and not c.relrowsecurity
         and not exists (select 1 from pg_depend d where d.objid = c.oid and d.deptype = 'e')`,
    );
    expect(open).toEqual([]);
  });
});
