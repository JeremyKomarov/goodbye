# Now

The working file. **One step at a time, rewritten as the work moves** — not appended to.
`npm run guard` fails if this disagrees with the `[~]` step in the phase files.

**Step:** 41.1 — `mysql2` 3.24.6 → 3.26.0
**Since:** 2026-12-01
**State:** 3.26.0 is in, tested and shown to close the injection; `cross-spawn` 7.1.2 too. Left: deploy, then a live session and room read.
**Blocked by:** the merge and deploy of `driver-advisories`.

---

`—` in **Step** means idle: no phase file has a `[~]` step. Otherwise **Step** is the id of the
one step marked `[~]`, and **State** is what is done of it and what is left, in a line or two.
See [`../.agents/docs/05-WORKFLOW.md`](../.agents/docs/05-WORKFLOW.md) §2.
