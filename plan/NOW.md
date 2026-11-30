# Now

The working file. **One step at a time, rewritten as the work moves** — not appended to.
`npm run guard` fails if this disagrees with the `[~]` step in the phase files.

**Step:** 31.3 — fetchers stop sending a bearer token; `useSessionUser` reads `GET /api/session`; "not you?" ends this browser's session
**Since:** 2026-11-30
**State:** fetchers still send a Supabase bearer; useSessionUser, useJoinRoom and useSwitchUser still use core/supabase/session.ts.
**Blocked by:** —

---

`—` in **Step** means idle: no phase file has a `[~]` step. Otherwise **Step** is the id of the
one step marked `[~]`, and **State** is what is done of it and what is left, in a line or two.
See [`../.agents/docs/05-WORKFLOW.md`](../.agents/docs/05-WORKFLOW.md) §2.
