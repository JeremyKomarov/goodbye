# 35 — A visitor's data stays with that visitor

**Goal:** no per-visitor answer can be cached and served to someone else, no room is listed by a
search engine, and every write to a room checks that the caller belongs to that room — each shown
by a check that fails without it.
**Depends on:** 33
**Status:** in progress

## Steps

`[ ]` not started · `[~]` in flight now (one, and `plan/NOW.md` names it) · `[x]` done, struck through.

**Status** above, this file's markers, the row in `00-INDEX.md` and `NOW.md` all say the same
thing, or `npm run guard` fails: `in progress` means exactly one `[~]`, and a `[~]` means
`in progress` (`05 §2`).

- [~] 35.1 — every API answer that reads a session or a room says `Cache-Control: private, no-store`, set in one place; checked through Hostinger's CDN with two browsers' cookies on `/api/rooms/<slug>/me` (M)
- [ ] 35.2 — `Strict-Transport-Security` in `next.config.ts`'s headers, unless `curl -I` on the live site shows the CDN already sends it (S)
- [ ] 35.3 — every room page says `noindex`, as the admin page does, and `app/robots.ts` exists; a room link pasted into WhatsApp still shows its card (S)
- [ ] 35.4 — a test per write route under `/api/rooms/[slug]` with a session that plays in another room: refused, nothing written (M)
- [ ] 35.5 — run `/security-review` over `src/server` and `src/app/api`; each finding is fixed here or becomes a step of this phase (M)

## Done when

`curl -I` on the live site shows HSTS, and `private, no-store` on `/api/rooms/<slug>/me` through
the CDN. A room page's HTML carries `noindex`. Removing a room-membership check turns a 35.4 test
red.

## Notes

- 35.1 is why this phase is second. Hostinger's CDN (`server: hcdn`) sits in front of the app, and
  nothing in the repository sets a cache header on a per-visitor answer. Phase 33's two-phone check
  would pass even if the CDN could cache one, as long as nothing was cached yet. Read the CDN's own
  cache-status header on a second request, not only the body.
- Room links carry the group's names and goodbyes, and only the admin page says `noindex` today.
  Don't disallow `/r/` in `robots.txt`: a crawler that may not fetch the page never sees its
  `noindex`, and can list the bare link anyway.
- 35.1, on `next start`: `GET /api/me/session` — which user this browser is — answered 200 with no
  `Cache-Control` at all, and every error answer (404, 403, 401) had none either, while other
  dynamic GETs had Next's `no-store`. `handlingApiErrors` now gives any answer without its own
  `private, no-store` (`PRIVATE_ANSWER`). Next still swaps in its own `no-store` on some routes,
  which forbids storing just the same. The link previews keep their own (38.4); `/live` keeps
  `no-cache, no-transform`, room-wide and the header it was proven live with in 33.4.
