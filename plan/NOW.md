# Now

The working file. **One step at a time, rewritten as the work moves** — not appended to.
`npm run guard` fails if this disagrees with the `[~]` step in the phase files.

**Step:** 34.5 — choose how a green commit is released, and point hPanel at it
**Since:** 2026-11-30
**State:** jobs 34.1–34.4 are on `release-gate`, not yet run on GitHub. Waiting on the owner's choice: a `production` branch CI fast-forwards, or a protected `main`.
**Blocked by:** the owner's choice of release, and hPanel's deploy branch, which only the owner can change.

---

`—` in **Step** means idle: no phase file has a `[~]` step. Otherwise **Step** is the id of the
one step marked `[~]`, and **State** is what is done of it and what is left, in a line or two.
See [`../.agents/docs/05-WORKFLOW.md`](../.agents/docs/05-WORKFLOW.md) §2.
