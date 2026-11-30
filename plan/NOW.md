# Now

The working file. **One step at a time, rewritten as the work moves** — not appended to.
`npm run guard` fails if this disagrees with the `[~]` step in the phase files.

**Step:** 33.1 — remove `@supabase/supabase-js`, `core/supabase/`, `supabase/migrations/`, its env values and CSP origins; the `MYSQL_*` values in `env.server.ts`
**Since:** 2026-11-30
**State:** `core/supabase/` already gone (32.3); the package, the server client, `supabase/migrations/`, the env values and the CSP origins are left.
**Blocked by:** —

---

`—` in **Step** means idle: no phase file has a `[~]` step. Otherwise **Step** is the id of the
one step marked `[~]`, and **State** is what is done of it and what is left, in a line or two.
See [`../.agents/docs/05-WORKFLOW.md`](../.agents/docs/05-WORKFLOW.md) §2.
