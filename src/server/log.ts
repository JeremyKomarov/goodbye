import "server-only";

// The server's log — hPanel's, on Hostinger. Every line this app writes starts with one prefix, so
// a search for it finds the app's lines among Next's own (plan 36.3).

export const LOG_PREFIX = "[goodbye]";

/** Something that happened: `[goodbye] <what> <details…>`, on stdout. */
export function logInfo(what: string, ...details: unknown[]): void {
  console.log(LOG_PREFIX, what, ...details);
}

/** A failure: the same line on stderr, an error's stack with it. */
export function logError(what: string, ...details: unknown[]): void {
  console.error(LOG_PREFIX, what, ...details);
}
