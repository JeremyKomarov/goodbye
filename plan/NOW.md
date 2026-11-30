# Now

The working file. **One step at a time, rewritten as the work moves** — not appended to.
`npm run guard` fails if this disagrees with the `[~]` step in the phase files.

**Step:** 32.1 — an in-process room bus; `GET /api/rooms/[slug]/live` streams it with a heartbeat, `POST` carries presence, typing and emoji
**Since:** 2026-11-30
**State:** not started; live updates still go through Supabase Realtime.
**Blocked by:** —

---

`—` in **Step** means idle: no phase file has a `[~]` step. Otherwise **Step** is the id of the
one step marked `[~]`, and **State** is what is done of it and what is left, in a line or two.
See [`../.agents/docs/05-WORKFLOW.md`](../.agents/docs/05-WORKFLOW.md) §2.
