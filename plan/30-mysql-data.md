# 30 — MySQL holds the data

**Goal:** every `server/db/*.repo.ts` reads and writes Hostinger MySQL through `mysql2`, with the
rules Postgres held in policies, triggers and functions moved into the statements and the repos.
Today they all go to Supabase.
**Depends on:** 28
**Status:** done

## Steps
`[ ]` not started · `[~]` in flight now (one, and `plan/NOW.md` names it) · `[x]` done, struck through.

**Status** above, this file's markers, the row in `00-INDEX.md` and `NOW.md` all say the same
thing, or `npm run guard` fails: `in progress` means exactly one `[~]`, and a `[~]` means
`in progress` (`05 §2`).

- [x] ~~30.1 — write the MySQL schema as one migration (users and sessions included), a runner that applies pending migrations on the first query, and a local MariaDB in Docker for `test:db` (M)~~
- [x] ~~30.2 — port rooms, hosts, rate limits and login codes; `finalize_room` and `admin_lock_room` become a transaction, the winner draw TypeScript over `allSlots` (L)~~
- [x] ~~30.3 — port players, votes, scores and the wall, each old policy or trigger a condition in its statement or a check before it (L)~~
- [x] ~~30.4 — test players, votes, scores and the wall against MySQL with users made in the test, passing on MariaDB 11.4 and 10.11 and MySQL 8.4 (M)~~

## Done when
`npm run test:db` passes against MariaDB 11 and MySQL 8 in Docker: a room is made, joined,
voted, locked to its winner, posted to and scored in, all in MySQL.

## Notes
Hostinger's engine is unknown until the first deploy, so everything is checked on MariaDB 11.4 and
10.11 and on MySQL 8.4. Times are written as `Date`s: MariaDB refuses an ISO string with a zone.
The repos take the caller's `userId` instead of a token: with no per-user database role, the
statement that writes carries each rule as a condition. The route `*.db.test.ts` still sign in
through Supabase; they move to the cookie in 31.1.
