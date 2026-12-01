# 43 — The build logs no failure that didn't happen

**Goal:** `next build` writes none of the app's `[goodbye]` lines, because `handlingApiErrors` passes
Next's own errors on instead of answering them 500. CI's build fails if one comes back.
**Depends on:** 36
**Status:** done

## Steps

`[ ]` not started · `[~]` in flight now (one, and `plan/NOW.md` names it) · `[x]` done, struck through.

**Status** above, this file's markers, the row in `00-INDEX.md` and `NOW.md` all say the same
thing, or `npm run guard` fails: `in progress` means exactly one `[~]`, and a `[~]` means
`in progress` (`05 §2`).

- [x] ~~43.1 — `handlingApiErrors` passes Next's own errors on (`unstable_rethrow`): `connection()`'s rejection when the prerender ends, `notFound()`, `redirect()`. None of them becomes a logged 500 (S)~~
- [x] ~~43.2 — CI's build job fails on any `[goodbye]` line in `next build`'s output (S)~~

## Done when

`npm run build` prints no `[goodbye]` line, and `/api/health` is still `ƒ` (dynamic) in its route
table. The live `/api/health` still answers at request time, with its uptime counting up. CI's
build job fails on the output of a build made before 43.1.

## Notes

- Seen in Hostinger's build log for `65aca40` (2026-12-01), and locally:
  `[goodbye] api /api/health Error: During prerendering, \`connection()\` rejects when the
  prerender is complete`, then `[goodbye] api 500 GET /api/health`, twice per build. The build
  carried on and the route still came out `ƒ`, so the live answer was right. The log was wrong:
  a 500 that no visitor got, and the same line a real one would be.
- Why: with Cache Components, `next build` runs each GET Route Handler to prerender it.
  `connection()` hands back a promise that Next rejects when the prerender ends
  (`digest: 'HANGING_PROMISE_REJECTION'`), and Next expects that rejection to reach it.
  The wrapper's `catch` took it for the handler's own failure.
- 43.1: `unstable_rethrow(error)` at the top of the wrapper's `catch`. It rethrows what Next
  throws for itself (`isHangingPromiseRejectionError` among them), and a route's own failure is
  handled as before. With it, a local `npm run build` printed no `[goodbye]` line (4 before), and
  `/api/health` was still `ƒ`. The test throws `notFound()` and `redirect()` through the wrapper:
  both reach the caller unchanged, and nothing is logged. It fails without the fix.
- 43.2: the build job's step tees `next build`'s output to `build.log` and fails on a `[goodbye]`
  line, with `set -o pipefail` (GitHub's default `bash -e` has none) so a failed build still fails
  it. Run locally on the output of the build before 43.1, it exits 1; on the build after, 0.
  A line from `logInfo` fails it too: nothing the app does at build time should log.
