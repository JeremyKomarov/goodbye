// What this build is: the commit it was built from, written in by `next build` (`next.config.ts`,
// plan 36.1), or `unknown` where it wasn't — a test run, or a builder with no git. Not a secret:
// `/api/health` answers it.
export const BUILD_SHA = process.env.BUILD_SHA || "unknown";
