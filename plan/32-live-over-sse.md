# 32 — Live updates over server-sent events

**Goal:** the room's changes, presence, typing and emoji rain reach every open screen through an
event stream the app serves itself, instead of Supabase Realtime.
**Depends on:** 31
**Status:** done

## Steps
`[ ]` not started · `[~]` in flight now (one, and `plan/NOW.md` names it) · `[x]` done, struck through.

**Status** above, this file's markers, the row in `00-INDEX.md` and `NOW.md` all say the same
thing, or `npm run guard` fails: `in progress` means exactly one `[~]`, and a `[~]` means
`in progress` (`05 §2`).

- [x] ~~32.1 — an in-process room bus; `GET /api/rooms/[slug]/live` streams it with a heartbeat, `POST` carries presence, typing and emoji (M)~~
- [x] ~~32.2 — every write, deletes included, announces its table on the room's bus (M)~~
- [x] ~~32.3 — `joinRoomChannel` over `EventSource` with the same handlers; a reconnect re-reads everything (M)~~

## Done when
Two browsers in one room: a goodbye, a vote, the typing line and the emoji rain show on the other
without a reload, and the host's page follows the vote.

## Notes
- Done-when checked on 2026-11-30 against local MariaDB 11.4 (`next dev`), in three browsers: two
  players at 360px and 1280px and the host's page. Presence (2 here, then 1 when a tab closed), a
  vote on the other player's nav and on the host's count, the typing line, a goodbye and the emoji
  rain all showed without a reload; no failed request, page error or CSP violation.
- `core/supabase/` went with 32.3: nothing else used the browser client. 33.1 is left with the
  package, the server client, the env values and the CSP origins.
- The heartbeat is a named `ping` event with data, not a comment: a script can't see a comment,
  and a browser drops an event with empty data.
