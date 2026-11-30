# 31 — The app's own session replaces Supabase Auth

**Goal:** a browser is signed in by an httpOnly session cookie the app issues and checks against
MySQL; Supabase Auth is no longer called.
**Depends on:** 30
**Status:** done

## Steps
`[ ]` not started · `[~]` in flight now (one, and `plan/NOW.md` names it) · `[x]` done, struck through.

**Status** above, this file's markers, the row in `00-INDEX.md` and `NOW.md` all say the same
thing, or `npm run guard` fails: `in progress` means exactly one `[~]`, and a `[~]` means
`in progress` (`05 §2`).

- [x] ~~31.1 — `POST /api/session` makes a user and sets the cookie; `requireCaller` reads the cookie and refuses a cross-site `Origin`; the route `*.db.test.ts` sign in by cookie (M)~~
- [x] ~~31.2 — a login code signs in by cookie; a fresh code signs out the user's other sessions but not this one, so `holdingSession` and `restoreSession` go (M)~~
- [x] ~~31.3 — fetchers stop sending a bearer token; `useSessionUser` reads `GET /api/session`; "not you?" ends this browser's session (M)~~

## Done when
A player joins in one browser, takes their code to a second, and comes in as the same player;
"not you?" in the first asks for a name again.

## Notes
- Done-when checked on 2026-11-30 against local MariaDB 11.4 (`next dev`): Dana joined in a 360px
  browser, a 1280px browser came in as the same user id with the code typed in lower case, and
  "not you?" in the first brought back the name field while the second stayed signed in.
- The gate still tries the name first and asks for a code on `name_taken`, as before: a second
  device makes a spare user on the way, whose session sign-in then ends. 33.2's cleanup timer
  deletes users with no session and no room.
- `e2e/rooms.ts` still seats players through Supabase Auth, which no handler reads any more, so the
  specs that write fail locally (CI runs none of them) until 33.2 moves them to MySQL.
