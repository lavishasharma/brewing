/**
 * Caps that keep a public demo cheap and tidy. Site-wide limits matter most:
 * anyone can open a new guest account, but nobody can get past these.
 */
export const LIMITS = {
  guestsPerDay: 300,
  trailsPerPerson: 60,
  stopsPerTrail: 20,
  photosPerStop: 4,
  /** Bytes per photo after the browser has resized it. */
  photoBytes: 1_500_000,
  /** Bytes of photos across the whole site. */
  allPhotoBytes: 250_000_000,
  plansPerPersonPerDay: 5,
  plansPerDay: 20,
  menusPerPersonPerDay: 5,
  menusPerDay: 20,
} as const;

/** Thrown when a cap is reached. The message is safe to show. */
export class LimitError extends Error {}
