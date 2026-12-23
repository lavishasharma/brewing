import { io } from "next/cache";
import { asUser, type Query } from "./db";
import { getViewer, type Viewer } from "./session";

/**
 * Database reads for pages. Both wait for a real request first, so building the
 * site never needs a database.
 */
export async function readAsViewer<T>(
  run: (q: Query, viewer: Viewer | null) => Promise<T>,
): Promise<T> {
  const viewer = await getViewer();
  await io();
  return asUser(viewer?.id ?? null, (q) => run(q, viewer));
}

/** What anyone can see, whoever is asking. */
export async function readPublic<T>(run: (q: Query) => Promise<T>): Promise<T> {
  await io();
  return asUser(null, run);
}
