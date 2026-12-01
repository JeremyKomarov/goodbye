# Now

The working file. **One step at a time, rewritten as the work moves** — not appended to.
`npm run guard` fails if this disagrees with the `[~]` step in the phase files.

**Step:** 36.5 — a red push to `main` is seen not to deploy
**Since:** 2026-12-01
**State:** second try, with hPanel now on `production` (owner, 2026-12-01): a commit that fails `verify` is pushed to `main`; watching that `production` and the live `/api/health` stay at `694f249`. 36.4 waits on the owner's UptimeRobot monitor.
**Blocked by:** —

---

`—` in **Step** means idle: no phase file has a `[~]` step. Otherwise **Step** is the id of the
one step marked `[~]`, and **State** is what is done of it and what is left, in a line or two.
See [`../.agents/docs/05-WORKFLOW.md`](../.agents/docs/05-WORKFLOW.md) §2.
