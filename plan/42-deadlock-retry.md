# 42 — A deadlock is tried again, not answered 502

**Goal:** a write that InnoDB picks as a deadlock's victim (errno 1213) is run again by the client
and lands, where today the visitor gets `upstream_failed` (502) for a collision they didn't cause.
**Depends on:** 30
**Status:** done

## Steps

`[ ]` not started · `[~]` in flight now (one, and `plan/NOW.md` names it) · `[x]` done, struck through.

**Status** above, this file's markers, the row in `00-INDEX.md` and `NOW.md` all say the same
thing, or `npm run guard` fails: `in progress` means exactly one `[~]`, and a `[~]` means
`in progress` (`05 §2`).

- [x] ~~42.1 — read the four `transaction()` callers: nothing outside the database happens inside `work`, so running it again is safe (S)~~
- [x] ~~42.2 — `client.ts`: a statement on the pool picked as a deadlock's victim runs again, up to twice after a short random wait; a `transaction()` runs again whole, never one statement inside it; each retry logged (M)~~
- [x] ~~42.3 — `client.db.test.ts`: two transactions made to deadlock both commit, a pool statement made the victim lands, and a third deadlock in a row still throws (M)~~

## Done when

`test:db` in CI makes two transactions deadlock, and a pool statement the victim of one: each
ends with its write committed and `[goodbye] db deadlock` in the log. A deadlock that keeps
happening still reaches the repo's `upstream_failed`.

## Notes

- Seen in CI on `cdd5921` (2026-12-01): `cross-room.db.test.ts:86`, `saveReaction`'s
  `INSERT … SELECT … ON DUPLICATE KEY UPDATE` on `wall_reactions`, deadlocked with another test
  file writing at the same time: "Deadlock found when trying to get lock; try restarting
  transaction", 502 instead of 204. A real room's wall at the end of a party can collide the same
  way (reactions, a host deleting a message, the clean-up's cascades).
- Only 1213. A lock-wait timeout (1205) has waited 50s already, and inside a transaction InnoDB
  rolls back only the statement, not the transaction: running it again is not the same thing.
- InnoDB rolls back the victim's whole transaction, so a retry inside a transaction would run on
  top of nothing. That is why `transaction()` retries `work`, and its `tx` never retries.
- 42.1: `savePlayerName`, `insertRoom`, `finalizeRoom` and `lockRoomNow` read and write the
  database and throw `ApiError`s, nothing else. What they draw inside `work` — `newSlug()`, a tie's
  `randomInt`, `Date.now()` — is drawn again on a second run, as the first one's writes are gone.
  The announces happen in the handlers, after the repo returns. The pool's statements stand alone
  (autocommit); `hitRateLimit` reads its count from the same statement's `insertId`, so a second
  run on another connection still answers its own count.
- 42.2: `againAfterDeadlock` in `client.ts` wraps each pool statement (`on(pool, true)`) and
  `transaction()`'s whole run; the `tx` a `work` gets is `on(connection, false)`. Waits 10–60ms,
  drawn, before each run again. The line: `[goodbye] db deadlock, retry <n> <what>`, `what` being
  `transaction` or the statement's first 48 characters — placeholders, never a value.
  `isDeadlock` sits beside `isDuplicateKey`. No repo changes: their `.catch(failed)` sees a
  deadlock only once the retries are spent.
- 42.3: three tests on `rate_limits` rows of their own. Two transactions each hold one row and ask
  for the other's: three runs of `work` between them, each row bumped exactly twice, and
  `db deadlock, retry 1 transaction` logged. A transaction that has first changed 20 rows holds
  one row and asks for a second, which a pool `UPDATE … IN (?, ?)` holds while waiting on the
  first: InnoDB rolls back the lighter, the statement, which runs again and lands. A `work` that
  throws errno 1213 every time runs three times and then throws it; a duplicate key, once.
  On the `client.ts` before 42.2, the first two fail with "Deadlock found when trying to get lock"
  — the error CI saw. 15 runs in a row green locally on MariaDB; `test:db` 84/84.
