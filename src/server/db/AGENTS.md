# `server/db/` — the database

MySQL — Hostinger's in production, MySQL 8 and MariaDB 10.11+ alike. The schema is `migrations/`,
applied by `client.ts` on the first query. Features and handlers import named async functions from
`*.repo.ts`, never the client (`01 §8`). `npm run db:up` starts a local MariaDB (`compose.yaml`)
for `npm run dev` and `npm run test:db`.

What Postgres judged in row-level security and triggers is the repos' to judge now: each rule is a
condition of the statement that writes. A test that writes cleans up.
Such a test is named `*.db.test.ts` and skips unless `MYSQL_HOST` is in the environment;
`npm run test:db` runs them with `.env.local` loaded. `e2e/room.spec.ts` writes the same way:
a throwaway room, deleted with its users afterwards. Every test room's group ends "— delete me"; one
an interrupted run left is swept, an hour on, before the next run (`e2e/sweep.ts`).

| File | What | Rule |
|---|---|---|
| `client.ts` | `sql()` — the pool, as `rows<T>()` and `run()`; `transaction(work)` — one connection, committed or rolled back; `closeDatabase()` for a test run; `isDuplicateKey`, `isCheckFailure`, `isDeadlock`. The pool opens once the pending `migrations/` have run, under a lock, in UTC. A deadlock's victim (1213) runs again, `DEADLOCK_RETRIES` (2) times at most, logged: a pool statement on its own, a `transaction()` from the start of `work` — never one statement inside it (plan 42). | Imported by the `*.repo.ts` files here and nothing else (ESLint), and `mysql2` by nothing outside this folder (`e2e/` aside). Times are passed as `Date`, never as ISO strings, which MariaDB refuses. A `transaction()`'s `work` touches nothing but the database, as it may run three times. No repo retries on its own. |
| `migrations/` | `MIGRATIONS` — `{ id, sql }` in order; `0001-init.ts`, the whole schema for MySQL 8 and MariaDB 10.11+. Recorded in `schema_migrations`. | A schema change is a new entry at the end, never an edit to an applied one. |
| `users.repo.ts` | MySQL. `createUser`, `createSession(userId, tokenHash)`, `userIdForSession(tokenHash)`, `deleteSession(tokenHash)`, `deleteOtherSessions(userId, keepHash)` (a new login code), `deleteUsers(ids)` (cascading to everything they did). | `server/auth/session.ts` and the session, sign-in and login-code handlers. |
| `wall.repo.ts` | MySQL. `listWallMessages` (the newest `WALL_LIMIT`, oldest first), `listWallReactions`, `countWallMessages`, `findWallMessage`; for the caller, `insertWallMessage(roomId, userId, body)` (under their player name; `too_fast` within 3 seconds of their last), `saveReaction` (`forbidden` unless a player and the room's message), `removeReaction`; the host's `deleteWallMessage`. | The caller's `userId` comes from `requireCaller`, never the body. Each rule is a condition of the `INSERT … SELECT` that writes, so nothing slips between a check and the write. |
| `scores.repo.ts` | MySQL. `listBestScores(roomId)` — each player's best per game (`ROW_NUMBER()`; Runaway's lowest), under their player name; `insertScore(roomId, userId, …)` — `games_closed` once the host has left. | Same. The ranges are checked before the call (`SubmitScoreInputSchema`) and again by the table. |
| `login-codes.repo.ts` | MySQL. `findLoginCode`, `findLoginCodes(userIds)`, `saveLoginCode` — `login_codes`, read and written by the server alone. | Read by the code handler and the host's page. |
| `rooms.repo.ts` | MySQL. `insertRoom` (room + admin-token hash in one transaction; a taken slug is drawn again), `findRoomBySlug`, `findRoomLocale` (the proxy's, docs/DECISIONS.md #13), `findAdminTokenHash`, `deleteRoom`, `finalizeRoom` → `{ room, locked }` (locks to the winner once voting is over, idempotent, the room's row held while the hour is drawn; `locked` only for the call that did it); the host's `lockRoomNow`, `reopenRoom`, `markExited` (once; null if already exited), `undoExit`; `RoomRecord`. The winner: the most voted hour, a tie drawn with `randomInt`; with no votes, the first of `allSlots` on or after the close. | Rows are mapped to camelCase here; snake_case never leaves this file. Times leave as ISO strings in UTC. A database failure is logged and throws `upstream_failed`. |
| `players.repo.ts` | MySQL. `listPlayers(roomId)` — `PlayerRecord`s, oldest first; `isPlayer(roomId, userId)`; `findPlayerName(roomId, userId)` — null if not joined. `savePlayerName(roomId, userId, name)` — join or rename; `name_taken` for another player's name, or the host's unless the caller is one of the host's devices. | Same. The room's row is held for the check and the write, so two people can't take one name at once. |
| `hosts.repo.ts` | MySQL. `listHostIds(roomId)` — the host's user ids. `addHost` — idempotent, without `INSERT IGNORE`, which would hide a missing user. | Same. Only the server writes this table, after `tokenMatches`. |
| `health.repo.ts` | `migrationState()` → `{ applied, pending }` — the ids in `schema_migrations` against this build's `MIGRATIONS`. A failure is thrown as it came. | `server/api/health.server.ts` alone, which times it. |
| `cleanup.repo.ts` | `deleteExpired(now)` → `CleanupCounts`: rooms 30 days after the exit or 60 after they were made, users of 30 days in no room, sessions past their cookie's 400 days, rate-limit windows over a day old (`RETENTION`). | `server/jobs/cleanup.ts` alone. Safe to repeat. |
| `rate-limits.repo.ts` | MySQL. `hitRateLimit(key, windowSeconds, max)` — one hit, counted and read in one statement (`LAST_INSERT_ID(expr)`); true while within `max`. | `server/api/rate-limit.server.ts` alone. |
| `votes.repo.ts` | MySQL. `listVotes(roomId)` — `VoteRecord`s. `saveVote(roomId, userId, slot)` — `forbidden` unless the room is voting, the hour is on or after the close, and the caller is a player and not the host; `withdrawVote` while voting. `deleteVoteOf` — the host's, when they claim the room. | Same. Which hours are the room's is the vote handler's check (`allSlots`). |

## Keep this file current

Adding, changing, or removing anything in this folder updates this file in the same change.
