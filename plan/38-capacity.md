# 38 — One process holds a full room, and a script can't fill it

**Goal:** the app's limits are measured, not guessed: a full room on Hostinger's resources keeps
writes fast, and one address can't take a room's streams or the process's.
**Depends on:** 36
**Status:** not started

## Steps

`[ ]` not started · `[~]` in flight now (one, and `plan/NOW.md` names it) · `[x]` done, struck through.

**Status** above, this file's markers, the row in `00-INDEX.md` and `NOW.md` all say the same
thing, or `npm run guard` fails: `in progress` means exactly one `[~]`, and a `[~]` means
`in progress` (`05 §2`).

- [ ] 38.1 — a load script, outside `verify`: N screens on one room (streams, joins, votes, wall posts, rain) against `next start` under Hostinger's memory limit; record memory per stream, p95 write time and the pool's wait (M)
- [ ] 38.2 — from 38.1, set `MAX_STREAMS_PER_ROOM`, a cap on streams per address per room and one per process, and a pool `connectionLimit` under Hostinger's `max_user_connections`; a test for each refusal (M)
- [ ] 38.3 — check the `session` budget (30 new browsers an hour per address) against a group joining from one office's Wi-Fi, and raise it if 38.1 allows (S)
- [ ] 38.4 — the link previews cached at the CDN (`public, s-maxage=300`), so a repeat request is not rendered again (S)
- [ ] 38.5 — a request body over 16 KB refused before it is parsed (S)
- [ ] 38.6 — the proxy's `roomLocales` map bounded, so a long-running process doesn't keep every slug it ever saw (S)
- [ ] 38.7 — on `SIGTERM`, every stream closes and the pool ends, so after a redeploy each screen reconnects within seconds (S)

## Done when

The load script's 200 screens on one room keep p95 writes under 500 ms within Hostinger's memory
limit, and a stream past the per-address cap is refused while a second address still joins.

## Notes

- Today one script can open 300 streams on a room from one address, and the room is then full
  for its real guests. Nothing caps streams across rooms, and the link previews render again on
  every request on the app's one process (docs/DECISIONS.md #19).
- Per-address caps must sit well above a group's size. Israeli mobile carriers put many phones
  behind one address (CGNAT), and an office on Wi-Fi shares one too.
- 200 screens and 500 ms are targets to confirm in 38.1, not measured numbers.
