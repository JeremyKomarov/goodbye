# Now

The working file. **One step at a time, rewritten as the work moves** — not appended to.
`npm run guard` fails if this disagrees with the `[~]` step in the phase files.

**Step:** 36.4 — the uptime check: chosen, recorded, seen to alert once
**Since:** 2026-12-01
**State:** 36.1–36.3 are on `health-and-uptime`, not yet live. The check is the owner's to choose and sign up for; it points at `/api/health` once that is deployed.
**Blocked by:** the owner's choice of uptime check, and the deploy of `health-and-uptime`.

---

`—` in **Step** means idle: no phase file has a `[~]` step. Otherwise **Step** is the id of the
one step marked `[~]`, and **State** is what is done of it and what is left, in a line or two.
See [`../.agents/docs/05-WORKFLOW.md`](../.agents/docs/05-WORKFLOW.md) §2.
