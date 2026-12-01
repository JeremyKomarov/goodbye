# 39 — Real phones, WhatsApp's browser, and screen readers

**Goal:** the room works where its guests open it, inside WhatsApp's browser on an iPhone and an
Android phone, and an accessibility check runs on every screen in CI.
**Depends on:** 34
**Status:** not started

## Steps

`[ ]` not started · `[~]` in flight now (one, and `plan/NOW.md` names it) · `[x]` done, struck through.

**Status** above, this file's markers, the row in `00-INDEX.md` and `NOW.md` all say the same
thing, or `npm run guard` fails: `in progress` means exactly one `[~]`, and a `[~]` means
`in progress` (`05 §2`).

- [ ] 39.1 — `@axe-core/playwright` in the e2e specs on the landing, room, wall, board, games and admin, in both languages at 360px; a serious or critical violation fails the test (M)
- [ ] 39.2 — a room run from a link opened in WhatsApp on a real iPhone and a real Android phone: the link's card in the chat (plan 35.3), join, vote, wall, rain, one game, the exit and the finale, and the live stream across a lock and unlock; each break becomes a step here (M)
- [ ] 39.3 — Lighthouse (mobile) on the live landing and a live room; record the scores here, and each one under 90 becomes a step (S)

## Done when

axe runs on every screen in CI and finds nothing serious, and a room opened from WhatsApp on both
phones reaches the finale with everyone seeing it live.

## Notes

- Every guest arrives through WhatsApp's in-app browser, which no automated test here runs. Its
  behaviour on a backgrounded tab is what decides whether the live stream reconnects.
