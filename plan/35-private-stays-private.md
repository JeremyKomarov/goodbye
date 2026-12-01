# 35 — A visitor's data stays with that visitor

**Goal:** no per-visitor answer can be cached and served to someone else, no room is listed by a
search engine, and every write to a room checks that the caller belongs to that room — each shown
by a check that fails without it.
**Depends on:** 33
**Status:** done

## Steps

`[ ]` not started · `[~]` in flight now (one, and `plan/NOW.md` names it) · `[x]` done, struck through.

**Status** above, this file's markers, the row in `00-INDEX.md` and `NOW.md` all say the same
thing, or `npm run guard` fails: `in progress` means exactly one `[~]`, and a `[~]` means
`in progress` (`05 §2`).

- [x] ~~35.1 — every API answer that reads a session or a room says `Cache-Control: private, no-store`, set in one place; checked through Hostinger's CDN with two browsers' cookies on `/api/me/session` (M)~~
- [x] ~~35.2 — `Strict-Transport-Security` in `next.config.ts`'s headers, unless `curl -I` on the live site shows the CDN already sends it (S)~~
- [x] ~~35.3 — every room page says `noindex`, as the admin page does, and `app/robots.ts` exists (S)~~
- [x] ~~35.4 — a test per write route under `/api/rooms/[slug]` with a session that plays in another room: refused, nothing written (M)~~
- [x] ~~35.5 — run `/security-review` over `src/server` and `src/app/api`; each finding is fixed here or becomes a step of this phase (M)~~

## Done when

`curl -I` on the live site shows HSTS, and `private, no-store` on `/api/me/session` through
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
- Live before 35.1 shipped: the CDN answered `x-hcdn-cache-status: DYNAMIC` on
  `GET /api/me/session` and passed 404s through, so nothing was kept. The header makes that hold
  whatever the CDN's settings are. 35.1 stays open for the same check once it is deployed.
- 35.2: `curl -I` on the live site shows no `Strict-Transport-Security`; `http://` already answers
  301 to `https://`.
- 35.2: `max-age=63072000`, production only, and no `includeSubDomains`, since the site may move
  to the owner's own domain, whose other subdomains it doesn't know. On `next start`, pages and API
  answers both carry it. Stays open for `curl -I` on the live site once deployed.
- `production` was made by PR #2's `release` run at `d01007b`, and the owner switched hPanel to it.
- 35.3: the room layout's metadata says `noindex, nofollow`, and next.config.ts sends the same
  `X-Robots-Tag` on `/r/*` and `/api/*` (a room's preview image too); the landing has neither. An
  e2e test checks both on a room's pages and the landing. On Hostinger's temporary domain the CDN
  serves its own robots.txt (`Googlebot: Disallow: /`) in place of `app/robots.ts`, which takes over
  on a domain of the owner's. Left for the deploy: a room link pasted into WhatsApp still shows its card.
- 35.4: `cross-room.db.test.ts` — room A's player, or A's admin token, against room B, on every
  write under `/api/rooms/[slug]` but the join (anyone with a link may join). Vote, wall, reaction
  (through B's link and A's), score, host claim, the host's actions and message delete, and "here"
  on the live stream: each refused or touching nothing of B's. All passed on the first run, so no
  hole was found. With `isPlayer` taken out of the scores route, "refuses a score in B" went red.
- 35.5: the `/security-review` skill reads a branch's diff, so the server tree was read by hand:
  sessions, the origin check, admin and session tokens (192 and 256 bits), sign-in budgets, every
  SQL `${}` (constants only), input lengths, error detail, and 35.1/35.4. Three findings, all fixed:
  an IPv6 caller's budgets were per address, so cycling through a /64 had no limit — now per /64
  (docs/DECISIONS.md #24); a room path with broken %-escapes threw in the proxy, a stack trace
  per request (Next still answers such a path 500 itself, API routes too, with nothing logged;
  live, the CDN answers 400 before it reaches the app); and the `.ics` file let a lone CR through
  a name. `npm run e2e` on the build: 42 passed.
  Already planned elsewhere: the body size (38.5), stream caps (38.2), preview caching (38.4).
- Live, after PR #6 deployed `be32f68` from `production` within a minute: two new browsers each got
  their own `user_id` from `GET /api/me/session`, twice each, `private, no-store` and the CDN's
  `DYNAMIC`; a 404 says `private, no-store`; every answer carries HSTS; `/r/<unknown>` has
  `X-Robots-Tag` and the `noindex` meta, the landing neither. The two test browsers are users in no
  room, which the clean-up removes after 30 days.
- The step and the check named `/api/rooms/<slug>/me`, which has no `GET`; the per-visitor `GET` is
  `/api/me/session`. A WhatsApp card from a real room link moved to 39.2, which opens one there.
