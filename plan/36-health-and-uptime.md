# 36 — Know it is up, and which commit is live

**Goal:** the owner learns the site is down from an alert, not from a guest, and the live site
names the commit it runs.
**Depends on:** 34
**Status:** in progress

## Steps

`[ ]` not started · `[~]` in flight now (one, and `plan/NOW.md` names it) · `[x]` done, struck through.

**Status** above, this file's markers, the row in `00-INDEX.md` and `NOW.md` all say the same
thing, or `npm run guard` fails: `in progress` means exactly one `[~]`, and a `[~]` means
`in progress` (`05 §2`).

- [x] ~~36.1 — the commit's SHA read at build time, and logged by `src/instrumentation.ts` when the server starts (S)~~
- [~] 36.2 — `GET /api/health`: the database answers `SELECT 1` within 2s, every migration is applied, the bus's open rooms and streams, uptime, the SHA; 503 when the database doesn't answer; `no-store`; no host name, user or secret in it (M)
- [ ] 36.3 — one log line for each 5xx and each answer slower than 2s, from `handlingApiErrors` (route, status, ms), and `unhandledRejection` and `uncaughtException` logged under the same prefix, so hPanel's log can be searched (S)
- [ ] 36.4 — choose the uptime check, record it in `docs/DECISIONS.md`, and see it alert once by stopping the app in hPanel (S)
- [ ] 36.5 — hPanel deploys `production` (docs/DECISIONS.md #23): the owner switches its branch, a push to `main` whose build fails is seen not to deploy with `/api/health` still naming the commit before it, and GitHub's homepage names the live URL, not Vercel's (S)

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
