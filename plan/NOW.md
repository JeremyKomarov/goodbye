# Now

The working file. **One step at a time, rewritten as the work moves** — not appended to.
`npm run guard` fails if this disagrees with the `[~]` step in the phase files.

**Step:** 31.1 — `POST /api/session` makes a user and sets the cookie; `requireCaller` reads the cookie and refuses a cross-site `Origin`; the route `*.db.test.ts` sign in by cookie
**Since:** 2026-11-30
**State:** sessions repo and cookie not started.
**Blocked by:** —

---

`—` in **Step** means idle: no phase file has a `[~]` step. Otherwise **Step** is the id of the
one step marked `[~]`, and **State** is what is done of it and what is left, in a line or two.
See [`../.agents/docs/05-WORKFLOW.md`](../.agents/docs/05-WORKFLOW.md) §2.
