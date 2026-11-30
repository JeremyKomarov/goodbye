# 40 — Guests know what is kept, and a host can delete the room

**Goal:** a page in both languages says what the app keeps about a guest and for how long, and a
host can delete their room and everything in it now, not in 30 days.
**Depends on:** 35
**Status:** not started

## Steps

`[ ]` not started · `[~]` in flight now (one, and `plan/NOW.md` names it) · `[x]` done, struck through.

**Status** above, this file's markers, the row in `00-INDEX.md` and `NOW.md` all say the same
thing, or `npm run guard` fails: `in progress` means exactly one `[~]`, and a `[~]` means
`in progress` (`05 §2`).

- [ ] 40.1 — the owner's choice: the contact for a deletion request, and the page's words on what is kept (S)
- [ ] 40.2 — a `/privacy` page in both languages, its periods read from `RETENTION` (`server/db/cleanup.repo.ts`): names, goodbyes, votes, scores, the session cookie, and an address in a rate-limit key for a day; linked from the landing and the join gate (M)
- [ ] 40.3 — "delete this room" on the host's page, confirmed first; it deletes the room's rows and ends its streams, and every screen on it shows the room gone (M)
- [ ] 40.4 — a rate-limit key holds a hash of the address, not the address (S)

## Done when

`/privacy` reads in both languages from a link on the landing. After "delete this room", the
room's link shows the not-found page and a query finds no row with the room's id.

## Notes

- The app keeps names and messages people wrote about leaving a job, and the audience is mostly
  in Israel. A page saying what is kept, for how long and whom to ask is what a public app owes
  its guests, whatever the law's thresholds.
