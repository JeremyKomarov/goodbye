// Which app the specs run against (playwright.config.ts): with `E2E_SERVER=start`, `next start` on a
// build made beforehand, as Hostinger runs it and CI tests it; otherwise the dev server.

/** The specs run against a production build (`next start`), not the dev server. */
export const ON_BUILD = process.env.E2E_SERVER === "start";
