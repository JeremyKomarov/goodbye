# 33 — Supabase is gone, Hostinger is the only host

**Goal:** nothing in the repository depends on Supabase or Vercel, and the app runs on Hostinger
against its MySQL.
**Depends on:** 32
**Status:** not started

## Steps
`[ ]` not started · `[~]` in flight now (one, and `plan/NOW.md` names it) · `[x]` done, struck through.

**Status** above, this file's markers, the row in `00-INDEX.md` and `NOW.md` all say the same
thing, or `npm run guard` fails: `in progress` means exactly one `[~]`, and a `[~]` means
`in progress` (`05 §2`).

- [ ] 33.1 — remove `@supabase/supabase-js`, `core/supabase/`, `supabase/migrations/`, its env values and CSP origins; the `MYSQL_*` values in `env.server.ts` (M)
- [ ] 33.2 — e2e and the sweep write through MySQL; old rooms, users, sessions and rate-limit windows are cleaned up on a timer (M)
- [ ] 33.3 — decisions that supersede #2 and #15, the `AGENTS.md` indexes, `.env.example` and the Hosting row (S)
- [ ] 33.4 — deploy to Hostinger with the `MYSQL_*` values set, and check a live room at 360px and 1280px (S)

## Done when
The Hostinger site makes a room, two phones join it and see each other live, and `grep -ri
supabase src` finds nothing.

## Notes
