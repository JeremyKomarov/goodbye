# 34 — Only a green commit reaches the live site

**Goal:** Hostinger deploys only a commit that built, passed `verify`, the database tests and end
to end in CI. Today every push to `main` deploys, whether it builds or not.
**Depends on:** 33
**Status:** done

## Steps

`[ ]` not started · `[~]` in flight now (one, and `plan/NOW.md` names it) · `[x]` done, struck through.

**Status** above, this file's markers, the row in `00-INDEX.md` and `NOW.md` all say the same
thing, or `npm run guard` fails: `in progress` means exactly one `[~]`, and a `[~]` means
`in progress` (`05 §2`).

- [x] ~~34.1 — pin Node to the version Hostinger runs: `engines` in `package.json`, an `.nvmrc`, and every CI job reading it (S)~~
- [x] ~~34.2 — a CI job that runs `npm run build`, so a page that only fails in a production build (no static shell, a webpack-only error) turns the push red (S)~~
- [x] ~~34.3 — a CI job that runs `npm run test:db` against a MariaDB or MySQL service at the version Hostinger's reports (`SELECT VERSION()` on the live database) (M)~~
- [x] ~~34.4 — CI's e2e against `next start` on that build and the same database service, so the room, admin and games specs run there instead of skipping; `E2E_NO_DATABASE` goes (M)~~
- [x] ~~34.5 — choose how a green commit is released, record it in `docs/DECISIONS.md`, and the job that releases it (M)~~
- [x] ~~34.6 — `.github/dependabot.yml` for npm and Actions: weekly, minor and patch grouped, each held to the same jobs (S)~~

## Done when

A commit that breaks `next build` turns CI red, and the `release` job moves `production` only to a
commit on `main` that `build`, `verify`, `test-db` and `e2e` all passed — first on PR #2's merge.

## Notes

- Found on 2026-11-30: `main` has no branch protection and hPanel deploys every push to it, so
  CI's result reaches no one. `next build` doesn't run in CI at all, and the e2e job runs without a
  database, so every spec that writes a room skips there.
- Recommended for 34.5: a `production` branch that a final CI job fast-forwards to the commit once
  every other job passes, and that hPanel deploys. The owner keeps pushing to `main` as now; a red
  push never ships; a rollback is resetting `production` to an older green commit (phase 37's
  runbook). The other way, a protected `main` behind pull requests, adds a PR to every change.
- GitHub's repository homepage still names the Vercel URL. Moved to 36.5, with the live URL.
- 34.2: a page reading `cookies()` outside `<Suspense>` passed `tsc` and `eslint` and failed
  `next build` ("encountered uncached or runtime data during prerendering"), so the `build` job is
  what catches it. The build needs the `MYSQL_*` values to parse but never connects.
- The workflow runs on a push to `main` and on a pull request, not on a push to any other branch,
  so this branch's jobs first run when it opens a PR. 34.5 adds the release branch's trigger.
- 34.3: the owner reads MariaDB 11.x on hPanel; CI uses `mariadb:11.4`, compose.yaml's. On a
  fresh database (CI's, every run) `test:db` crashed before any test: the sweep caught "no such
  table", and under Vitest's globalSetup that error's stack trace crashes Vite's source-map lookup
  (`code.charCodeAt is not a function`), on Node 22 and 26 alike. The sweep now asks
  `information_schema` instead. `test:db` loads `.env.local` only if it exists, and the job fails
  unless all 72 tests ran, none skipped — checked both ways locally.
- 34.4: `E2E_SERVER=start` runs Playwright against `next start`; the job builds first. With a
  MariaDB service, the specs that write run in CI, and `skipWithoutDatabase` throws there rather
  than skip. `/dev/error` is a 404 on a build, so `error.spec.ts` skips there and runs once more on
  the dev server. Rehearsed locally on a fresh `mariadb:11.4` with `CI=1`: 40 passed on the build
  (the 4 skipped are `error.spec.ts`), then 4 passed on the dev server; no test room left.
- 34.5: the owner chose the `production` branch (docs/DECISIONS.md #23). The `release` job only
  fast-forwards; rehearsed in a scratch repository: it makes `production` when there is none,
  moves it forward, leaves it alone when an older run ends late, and fails when `production` has
  left `main`'s line. Left for the owner once this merges and the first `release` run makes the
  branch: hPanel's deploy branch set to `production`, then a red push to `main` seen not to deploy.
- 34.6: weekly, minor and patch in one grouped PR, a major alone. Majors of `typescript` and
  `eslint` are ignored (they break together at config load, `05 §3`), and of `@types/node`, which
  follows `.nvmrc`. A Dependabot PR runs the same four jobs, and the release job never runs on one.
- Closed with hPanel still deploying `main`: switching its branch is the owner's, in hPanel, and a
  red push not deploying is seen best once `/api/health` names the live commit. Both moved to
  36.5 (`05 §2`: an unfinished step moves to a later phase rather than stay behind a green status).
- PR #1 was replaced by #2: GitGuardian flagged the build job's placeholder `MYSQL_PASSWORD:
  ci-has-no-database` as a generic password. #2 is the same commits with `goodbye`, as the other
  jobs have; all six checks passed and it merged.
