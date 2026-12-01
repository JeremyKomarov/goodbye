# 36 — Know it is up, and which commit is live

**Goal:** the owner learns the site is down from an alert, not from a guest, and the live site
names the commit it runs.
**Depends on:** 34
**Status:** done

## Steps

`[ ]` not started · `[~]` in flight now (one, and `plan/NOW.md` names it) · `[x]` done, struck through.

**Status** above, this file's markers, the row in `00-INDEX.md` and `NOW.md` all say the same
thing, or `npm run guard` fails: `in progress` means exactly one `[~]`, and a `[~]` means
`in progress` (`05 §2`).

- [x] ~~36.1 — the commit's SHA read at build time, and logged by `src/instrumentation.ts` when the server starts (S)~~
- [x] ~~36.2 — `GET /api/health`: the database answers `SELECT 1` within 2s, every migration is applied, the bus's open rooms and streams, uptime, the SHA; 503 when the database doesn't answer; `no-store`; no host name, user or secret in it (M)~~
- [x] ~~36.3 — one log line for each 5xx and each answer slower than 2s, from `handlingApiErrors` (route, status, ms), and `unhandledRejection` and `uncaughtException` logged under the same prefix, so hPanel's log can be searched (S)~~
- [x] ~~36.4 — choose the uptime check, record it in `docs/DECISIONS.md`, and see it alert once by stopping the app in hPanel (S)~~
- [x] ~~36.5 — hPanel deploys `production` (docs/DECISIONS.md #23): the owner switches its branch, a push to `main` whose build fails is seen not to deploy with `/api/health` still naming the commit before it, and GitHub's homepage names the live URL, not Vercel's (S)~~

## Done when

Stopping the app in hPanel sends the owner an email within ten minutes, and `/api/health` on the
live site names the commit phase 34's release put there.

## Notes

- Recommended for 36.4: an outside pinger (UptimeRobot's or Better Stack's free tier) on
  `/api/health` every five minutes, emailing after two failures. It reads a public URL; the app
  sends nothing anywhere, so phase 26's "no outside error service" stands. If the owner says no,
  36.2 still serves the runbook (phase 37).
- 36.1: Hostinger builds from a git clone, so `git rev-parse HEAD` should work at build time.
  Check it there; fall back to `unknown`, never fail the build over it.
- The live streams (`/live`) stay open by design. The slow-answer log times handlers that answer,
  not streams.
- 36.1: `next.config.ts` writes the SHA into the build through `env` (`BUILD_SHA` if set, else
  `git rev-parse HEAD`, else `unknown`); `core/config/build.ts` names it; `next start` logs
  `[goodbye] server started, commit <sha>`. Whether Hostinger's build has `.git` shows once
  `/api/health` is live (36.2): `unknown` there means it doesn't.
- 36.2: `GET`/`HEAD /api/health`. The database's question is `schema_migrations` (its answer is the
  `SELECT 1`, and says which migrations are in). A down answer is the error envelope with a new
  code, `unavailable` (503), not a second success shape (`03 §2`); the cause goes to the log once
  per check. One check serves every ask for 5s, so pinging it in a loop costs one query per 5s.
  On `next start` with the local MariaDB stopped: 503 in 8ms (`ECONNREFUSED` logged), 200 once it
  was back. A database that hangs is the unit test's (2s deadline). `connection()` keeps it out of
  the prerender; e2e's uptime moving between two asks on the build shows it.
- 36.3: `server/log.ts`, one prefix, `[goodbye]`; every `console.*` under `server/` moved onto it
  (the repos' failure lines, the clean-up, health). The route is its pattern, never a slug. Next
  already keeps the process up through an uncaught exception or rejection and logs it unprefixed;
  `register` adds the prefixed line with `uncaughtExceptionMonitor`, which can't change that. The
  two link-preview image routes aren't wrapped: a failure there is Next's own line. On `next
  start` with MariaDB stopped: `[goodbye] db rooms.repo Error: connect ECONNREFUSED …` and
  `[goodbye] api 502 GET /api/rooms/[slug] 3ms`.
- 36.1 live: `/api/health` named `849ff14`, the merge `production` had just moved to, so
  Hostinger's build has `.git`.
- 36.5, first try (2026-12-01): `0ead61b`, a commit whose only change was a test that always
  fails, was pushed to `main`. `verify` went red, the release job was skipped, and `production`
  stayed at `849ff14` — yet two minutes on, the live `/api/health` named `0ead61b`. Hostinger
  builds `main`, not `production`: the gate (docs/DECISIONS.md #23) gates nothing until hPanel's
  branch is `production`. Nothing broken went live — the test changed no code the site runs.
  Earlier phases could not tell, as `main` and `production` were the same commit each time. The
  next commit removed the test.
- 36.5, second try (2026-12-01), after the owner set hPanel's branch to `production`: hPanel
  redeployed `694f249`, `production`'s head. `4781525`, the same always-failing test, was pushed
  to `main`: `verify` red, `release` skipped, `production` still `694f249`, and the live
  `/api/health` named `694f249` for the eleven minutes watched, through one restart a minute and a
  half after the push (uptime back to 18s, the same commit). The gate holds. GitHub's homepage was
  already the live URL. The next commit removed the test.
- 36.4 (2026-12-01): the owner's UptimeRobot monitor on the live `/api/health` (docs/DECISIONS.md
  #25). The app stopped in hPanel sent the down email, and started again the up email; the live
  `/api/health` then answered `6ee6322` with an uptime of 1s.
