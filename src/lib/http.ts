import { type ImageType, imageType } from "./image-type";
import { LIMITS } from "./limits";

/** An error a page can show, as JSON. */
export const problem = (error: string, status: number) => Response.json({ error }, { status });

/**
 * Browsers label every request with where it came from. Route handlers use this
 * to turn away posts from other sites; server actions already do it themselves.
 */
export function isCrossSite(request: Request): boolean {
  const site = request.headers.get("sec-fetch-site");
  return site !== null && site !== "same-origin" && site !== "none";
}

export type Photo = { bytes: Uint8Array; mime: ImageType };

/** Reads a photo sent as the request body, or the error to answer with. */
export async function readPhoto(request: Request): Promise<Photo | Response> {
  const tooLarge = () => problem("That photo is too large.", 413);
  if (Number(request.headers.get("content-length") ?? 0) > LIMITS.photoBytes) return tooLarge();
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.length > LIMITS.photoBytes) return tooLarge();
  const mime = imageType(bytes);
  return mime ? { bytes, mime } : problem("Only JPEG, PNG and WebP photos work here.", 415);
}
