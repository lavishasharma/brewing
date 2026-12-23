"use server";

import { createHash, timingSafeEqual } from "node:crypto";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { adminPasscode } from "../admin";
import { asSystem, asUser } from "../db";
import { failure, type FormState, parseForm, requiredText } from "../forms";
import { isUuid } from "../ids";
import { decideClaim as settleClaim } from "../queries/claims";
import { endSession, getViewer, requireViewer } from "../session";

const SIGNED_OUT: FormState = { error: "You are signed out. Reload the page and try again." };

export async function rename(_: FormState, form: FormData): Promise<FormState> {
  const { data, error } = parseForm(z.object({ name: requiredText("Your name", 1, 60) }), form);
  if (error !== undefined) return { error };
  const viewer = await getViewer();
  if (!viewer) return SIGNED_OUT;
  try {
    await asUser(viewer.id, (q) =>
      q("update users set display_name = $2 where id = $1::text::uuid", [viewer.id, data.name]),
    );
    refresh();
    return { message: "Name saved." };
  } catch (err) {
    return failure(err);
  }
}

/** Removes the account with its trails, photos, saves and claims. */
export async function deleteAccount(): Promise<FormState> {
  const viewer = await getViewer();
  if (!viewer) return SIGNED_OUT;
  try {
    await asUser(viewer.id, (q) =>
      q("delete from users where id = $1::text::uuid", [viewer.id]),
    );
    await endSession();
  } catch (err) {
    return failure(err);
  }
  redirect("/");
}

/** Makes the current account an admin if the passcode matches ADMIN_PASSCODE. */
export async function unlockAdmin(_: FormState, form: FormData): Promise<FormState> {
  const expected = adminPasscode();
  if (!expected) return { error: "Admin access is not set up here." };

  // Hashing first gives timingSafeEqual inputs of equal length. The pause makes
  // guessing slow without needing to track attempts.
  const digest = (value: string) => createHash("sha256").update(value).digest();
  await new Promise((done) => setTimeout(done, 800));
  if (!timingSafeEqual(digest(String(form.get("passcode") ?? "")), digest(expected))) {
    return { error: "That passcode is not right." };
  }
  try {
    const viewer = await requireViewer();
    await asSystem((q) =>
      q("update users set role = 'admin' where id = $1::text::uuid", [viewer.id]),
    );
    refresh();
    return {};
  } catch (err) {
    return failure(err);
  }
}

export async function decideClaim(claimId: string, approve: boolean): Promise<FormState> {
  const viewer = await getViewer();
  if (!viewer?.isAdmin || !isUuid(claimId)) return { error: "Only an admin can do this." };
  try {
    await asUser(viewer.id, (q) => settleClaim(q, claimId, approve === true));
    refresh();
    return {};
  } catch (err) {
    return failure(err);
  }
}

export async function unpublishTrail(trailId: string): Promise<FormState> {
  const viewer = await getViewer();
  if (!viewer?.isAdmin || !isUuid(trailId)) return { error: "Only an admin can do this." };
  try {
    await asUser(viewer.id, (q) => q("select unpublish_trail($1::text::uuid)", [trailId]));
    refresh();
    return {};
  } catch (err) {
    return failure(err);
  }
}
