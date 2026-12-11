/** Shared by the client form and the server so both enforce the same rules. */
export const USERNAME_REGEX = /^[a-z][a-z0-9_]{2,23}$/;
export const USERNAME_HELP = "من 3 إلى 24 حرفًا: أحرف إنجليزية صغيرة وأرقام و _ ويبدأ بحرف";
export const PHONE_REGEX = /^\+?[0-9\s()-]{0,24}$/;

export function normalizeUsername(value: string): string {
  return value.trim().replace(/^@+/, "").toLowerCase();
}
