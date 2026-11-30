# 37 — The data survives a bad day

**Goal:** a backup of the live database has been restored and run, and the owner has a runbook for
a deploy, a rollback, a restore and a leaked password.
**Depends on:** 34, 36
**Status:** not started

## Steps

`[ ]` not started · `[~]` in flight now (one, and `plan/NOW.md` names it) · `[x]` done, struck through.

**Status** above, this file's markers, the row in `00-INDEX.md` and `NOW.md` all say the same
thing, or `npm run guard` fails: `in progress` means exactly one `[~]`, and a `[~]` means
`in progress` (`05 §2`).

- [ ] 37.1 — find what hPanel backs up of the database, how often and for how long, and record it in the runbook (S)
- [ ] 37.2 — restore one of those backups into the local MariaDB (`npm run db:up`) and open a real room from it at 360px (M)
- [ ] 37.3 — in `server/db/AGENTS.md`: a migration is expand-then-contract (a column the running code still reads goes one deploy later), and is run against a restored backup before it is pushed (S)
- [ ] 37.4 — `docs/RUNBOOK.md`: deploy, roll back (phase 34's way, done once live), restore, rotate the `MYSQL_*` password, where the log is and what its lines mean (phase 36) (M)

## Done when

The restored copy serves a room with its wall and votes as they were live, and a rollback done
from the runbook put the previous commit live, with `/api/health` showing its SHA.

## Notes

- The app migrates itself on its first query (docs/DECISIONS.md #20). A deploy with a bad
  migration fails every request until it is rolled back, and code can be rolled back but a
  migration that ran cannot. The backup is the only undo for it, which is why 37.3 runs a
  migration against one first.
