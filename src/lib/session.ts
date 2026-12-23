/**
 * Who is visiting. There is no sign-up: the first time someone saves something
 * they get a guest account, and a signed cookie remembers it.
 *
 * The cookie only holds the account id. Roles are read from the database on
 * every request, so they can be taken away.
 */
import { jwtVerify, SignJWT } from "jose";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { cache } from "react";
import { asSystem, asUser } from "./db";
import { isUuid } from "./ids";
import { LimitError, LIMITS } from "./limits";

export type Viewer = { id: string; name: string; isAdmin: boolean };

const COOKIE = "brewing_session";
const MAX_AGE_S = 90 * 24 * 60 * 60;

const GUEST_NAMES = [
  "Jalebi", "Momo", "Kulfi", "Chai", "Tikki", "Kahwa", "Laphing", "Kachori",
  "Filter Coffee", "Rabri", "Chole", "Thali", "Kebab", "Halwa", "Nimbu Soda", "Phirni",
];

function secret(): Uint8Array {
  const value = process.env.SESSION_SECRET;
  if (value && value.length >= 32) return new TextEncoder().encode(value);
  if (process.env.NODE_ENV === "production") {
    throw new Error("Set SESSION_SECRET to at least 32 random characters (see .env.example).");
  }
  return new TextEncoder().encode("local-development-only-never-used-in-production");
}

/** The current visitor's account, or null if they have not saved anything yet. */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  await io();

  const key = secret();
  const id = await jwtVerify(token, key, { algorithms: ["HS256"] }).then(
    ({ payload }) => payload.sub,
    () => undefined, // expired or tampered with
  );
  if (!isUuid(id)) return null;

  const [viewer] = await asUser(id, (q) =>
    q<Viewer>(
      `select id, display_name as name, role = 'admin' as "isAdmin"
       from users where id = $1::text::uuid`,
      [id],
    ),
  );
  return viewer ?? null;
});

/**
 * The current visitor's account, created on the spot if needed. Only call this
 * from server actions and route handlers, where cookies can be set.
 */
export async function requireViewer(): Promise<Viewer> {
  return (await getViewer()) ?? (await openGuestAccount());
}

async function openGuestAccount(): Promise<Viewer> {
  const viewer = await asSystem(async (q) => {
    const [{ count }] = await q<{ count: number }>(
      `select count(*)::int as count from users
       where not is_sample and created_at > now() - interval '1 day'`,
    );
    if (count >= LIMITS.guestsPerDay) {
      throw new LimitError("The demo has reached its guest limit for today. Please try tomorrow.");
    }
    const name = `Guest ${GUEST_NAMES[Math.floor(Math.random() * GUEST_NAMES.length)]}`;
    const [row] = await q<Viewer>(
      `insert into users (handle, display_name)
       values ('guest-' || left(replace(gen_random_uuid()::text, '-', ''), 12), $1)
       returning id, display_name as name, false as "isAdmin"`,
      [name],
    );
    return row;
  });

  const token = await new SignJWT()
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(viewer.id)
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE_S}s`)
    .sign(secret());
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE_S,
  });
  return viewer;
}

export async function endSession(): Promise<void> {
  (await cookies()).delete(COOKIE);
}
