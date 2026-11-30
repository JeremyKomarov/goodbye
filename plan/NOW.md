# Now

The working file. **One step at a time, rewritten as the work moves** — not appended to.
`npm run guard` fails if this disagrees with the `[~]` step in the phase files.

**Step:** 34.3 — a CI job that runs `npm run test:db` against MariaDB 11
**Since:** 2026-11-30
**State:** not begun: a `mariadb:11.4` service in CI, the `MYSQL_*` values pointed at it, and `test:db` reading them without `.env.local`.
**Blocked by:** —

---

`—` in **Step** means idle: no phase file has a `[~]` step. Otherwise **Step** is the id of the
one step marked `[~]`, and **State** is what is done of it and what is left, in a line or two.
See [`../.agents/docs/05-WORKFLOW.md`](../.agents/docs/05-WORKFLOW.md) §2.
