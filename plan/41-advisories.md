# 41 — No published advisory reaches the live site

**Goal:** the database driver and the toolchain carry none of the advisories published against
`mysql2` 3.24.6 and `cross-spawn` 7.0.6, and the live site still reads its rooms after the upgrade.
**Depends on:** 34
**Status:** done

## Steps
`[ ]` not started · `[~]` in flight now (one, and `plan/NOW.md` names it) · `[x]` done, struck through.

**Status** above, this file's markers, the row in `00-INDEX.md` and `NOW.md` all say the same
thing, or `npm run guard` fails: `in progress` means exactly one `[~]`, and a `[~]` means
`in progress` (`05 §2`).

- [x] ~~41.1 — `mysql2` 3.24.6 → 3.26.0: `test:db` on MariaDB 11.4 and e2e on a build, then a live room read once deployed (M)~~
- [x] ~~41.2 — `cross-spawn` 7.0.6 → 7.1.x in the lockfile (S)~~

## Done when
`npm ls mysql2 cross-spawn` names 3.26.0 and 7.1.x, CI is green on them, and the live site answers
a session and a room read from the database after the deploy.

## Notes
- The advisories, as they reach this app (2026-12-01):
  - `mysql2` ≤ 3.24.6, SQL injection when the server session has `NO_BACKSLASH_ESCAPES`: every
    statement here goes through `query()` with `?` placeholders, the affected path. Hostinger's
    `sql_mode` is unknown; the default has no `NO_BACKSLASH_ESCAPES`. Fixed in 3.25.0.
  - `mysql2` ≤ 3.25.0, the server's RSA key fetched without TLS: needs an impostor server, and
    MariaDB has no `caching_sha2_password`. Fixed in 3.26.0, which refuses that retrieval without
    TLS — so `test:db` against MySQL 8.4 without TLS may now fail with
    `PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED` on a cold server cache. Hostinger and CI are MariaDB.
  - `mysql2` 3.22.0–3.25.0, `enableCleartextPlugin` as a string: the option is never set here.
  - `cross-spawn` < 7.1.0, batch files on Windows: dev-only, through ESLint; CI and Hostinger run
    Linux. Upgraded anyway.
  - `minimatch` 10.2.6, pattern amplification: dev-only, through `@typescript-eslint`, fed the
    repository's own patterns, never a visitor's. No 10.x release fixes it yet; nothing to do.
- 41.1: on a throwaway MariaDB 11.4 started with `--sql-mode=NO_BACKSLASH_ESCAPES`, the advisory's
  payload through `query("SELECT ? AS v", [payload])`: 3.24.6 ran the injected `UNION` and answered
  the server's version; 3.26.0 answered the value as typed. 3.26.0 drops `named-placeholders`.
  `test:db` 79/79 on MariaDB 11.4, and e2e on a build, 42 passed.
- 41.2: `cross-spawn` 7.1.2, through ESLint, by `npm update`; nothing else in the lockfile moved.
- 41.1 live: `production` at `a90cec1` (#3, rebased on 41), its new client chunks served within
  minutes; a new session written and read back, and an unknown room's `not_found` from the rooms
  query — the database answers through 3.26.0.
