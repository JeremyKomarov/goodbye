# 42 — A deadlock is tried again, not answered 502

**Goal:** a write that InnoDB picks as a deadlock's victim (errno 1213) is run again by the client
and lands, where today the visitor gets `upstream_failed` (502) for a collision they didn't cause.
**Depends on:** 30
**Status:** in progress

## Steps

`[ ]` not started · `[~]` in flight now (one, and `plan/NOW.md` names it) · `[x]` done, struck through.

**Status** above, this file's markers, the row in `00-INDEX.md` and `NOW.md` all say the same
thing, or `npm run guard` fails: `in progress` means exactly one `[~]`, and a `[~]` means
`in progress` (`05 §2`).

- [~] 42.1 — read the four `transaction()` callers: nothing outside the database happens inside `work`, so running it again is safe (S)
- [ ] 42.2 — `client.ts`: a statement on the pool picked as a deadlock's victim runs again, up to twice after a short random wait; a `transaction()` runs again whole, never one statement inside it; each retry logged (M)
- [ ] 42.3 — `client.db.test.ts`: two transactions made to deadlock both commit, a pool statement made the victim lands, and a third deadlock in a row still throws (M)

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
