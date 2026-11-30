# 33 — Supabase is gone, Hostinger is the only host

**Goal:** nothing in the repository depends on Supabase or Vercel, and the app runs on Hostinger
against its MySQL.
**Depends on:** 32
**Status:** done

## Steps
`[ ]` not started · `[~]` in flight now (one, and `plan/NOW.md` names it) · `[x]` done, struck through.

**Status** above, this file's markers, the row in `00-INDEX.md` and `NOW.md` all say the same
thing, or `npm run guard` fails: `in progress` means exactly one `[~]`, and a `[~]` means
`in progress` (`05 §2`).

- [x] ~~33.1 — remove `@supabase/supabase-js`, `core/supabase/`, `supabase/migrations/`, its env values and CSP origins; the `MYSQL_*` values in `env.server.ts` (M)~~
- [x] ~~33.2 — old rooms, users, sessions and rate-limit windows are cleaned up on a timer (M)~~
- [x] ~~33.3 — decisions that supersede #2 and #15, the `AGENTS.md` indexes, `.env.example` and the Hosting row (S)~~
- [x] ~~33.4 — deploy to Hostinger with the `MYSQL_*` values set, and check a live room at 360px and 1280px (S)~~

## Done when
The Hostinger site makes a room, two phones join it and see each other live, and `grep -ri
supabase src` finds nothing.

## Notes
- `callerIp` keys the per-address budgets (new rooms, new browsers, sign-in) on the first
  `x-forwarded-for` entry, which decision #15 took from Vercel, whose proxy overwrites the header.
  If Hostinger's proxy appends to what the client sent instead, the first entry is the client's
  to choose. 33.4 checks which header Hostinger sets, with a request that sends its own.
- 33.1 took e2e and the sweep to MySQL too (`e2e/database.ts`): with the package gone they could
  not load. `npm run e2e` against MariaDB 11.4: 44 passed. Each spec browser now has an address of
  its own (`ownAddress`), since the new-browser budget is per address. The keyboard-started games
  wait for a hydrated page: an Enter before hydration was lost, 1 in 5 on a busy dev server.
- `next build` (webpack) passes; under `next start` the stream is sent uncompressed to a client
  that asks for gzip, and a join's change arrives at once.
- 33.4: live on Hostinger once hPanel's `MYSQL_HOST` was `localhost` and the password had no `#`
  (it read `Access denied … @'2a02:4780:…'` before). Two players and the host's page see joins,
  votes, typing, goodbyes and the rain at once. A closed tab leaves "here now" within 17s, at the
  next heartbeat, where it is at once locally: the CDN passes the close on only when a write fails.
- The address check failed as feared: the CDN keeps the client's `x-forwarded-for` first, so a
  made-up entry dodged the budgets. `callerIp` reads `x-real-ip`, else the last entry (#22).
- After the push, on the live site: thirty failed sign-ins and then a fresh made-up entry were both
  refused, and from one machine its IPv4 address was still let through while its spent IPv6 one
  was refused — one budget per visitor, which no header changes.

