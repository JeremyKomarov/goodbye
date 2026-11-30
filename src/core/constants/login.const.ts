// A player's login code: it lets them be the same player on another device. The server keeps it
// and checks it (`POST /api/me/sign-in`); the alphabet and length are the original app's.

/** No 0/O or 1/I/L: a code is read off one screen and typed on another. */
export const LOGIN_CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
export const LOGIN_CODE_LENGTH = 6;

/** What was typed, as a code: " k7p 2qx " → "K7P2QX". */
export function normalizeLoginCode(input: string): string {
  return input.toUpperCase().replace(/[^0-9A-Z]/g, "");
}
