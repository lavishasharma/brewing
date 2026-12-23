const MIN_LENGTH = 12;

/** The passcode that unlocks /admin, or null when it is missing or too short to be safe. */
export function adminPasscode(): string | null {
  const value = process.env.ADMIN_PASSCODE ?? "";
  return value.length >= MIN_LENGTH ? value : null;
}
