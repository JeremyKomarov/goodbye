# Now

The working file. **One step at a time, rewritten as the work moves** — not appended to.
`npm run guard` fails if this disagrees with the `[~]` step in the phase files.

**Step:** 36.4 — the uptime check: chosen, recorded, seen to alert once
**Since:** 2026-12-01
**State:** UptimeRobot chosen and recorded (docs/DECISIONS.md #25). Left: the owner's monitor on `/api/health`, then the app stopped in hPanel, and the down and up emails seen.
**Blocked by:** the owner's UptimeRobot monitor and the stop test.

---

`—` in **Step** means idle: no phase file has a `[~]` step. Otherwise **Step** is the id of the
one step marked `[~]`, and **State** is what is done of it and what is left, in a line or two.
See [`../.agents/docs/05-WORKFLOW.md`](../.agents/docs/05-WORKFLOW.md) §2.
