# Now

The working file. **One step at a time, rewritten as the work moves** — not appended to.
`npm run guard` fails if this disagrees with the `[~]` step in the phase files.

**Step:** 31.2 — a login code signs in by cookie; a fresh code signs out the user's other sessions but not this one, so `holdingSession` and `restoreSession` go
**Since:** 2026-11-30
**State:** sign-in with a code not started; the login-code route still sets a Supabase password.
**Blocked by:** —

---

`—` in **Step** means idle: no phase file has a `[~]` step. Otherwise **Step** is the id of the
one step marked `[~]`, and **State** is what is done of it and what is left, in a line or two.
See [`../.agents/docs/05-WORKFLOW.md`](../.agents/docs/05-WORKFLOW.md) §2.
