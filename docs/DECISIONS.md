# Decisions

This project's decisions — numbered from 1, and append-only. Once a decision is locked here, do
not re-open it without a documented reason: **add a new numbered entry that supersedes the old one
instead of editing history.** A superseded entry stays in place, marked, so the reasoning that
produced it is still readable.

The framework's own decisions — why the conventions in `.agents/` are what they are — are in
`.agents/docs/DECISIONS.md`, and update with it. Cite those as `.agents/docs/DECISIONS.md #N` and
these as `docs/DECISIONS.md #N`; `npm run guard` checks that both resolve.

Format: `## N. <the decision, stated as a claim>` · `**Locked YYYY-MM-DD.**` · the reasoning,
including the argument that was wrong · a blockquote for any rule that must survive verbatim.

---

## 1. This is a rebuild of `JeremyKomarov/goodbye`, porting behaviour, not structure

**Locked 2026-10-21.**

The original app works and is the specification: every screen, rule and SQL migration it has is
what this one must do. Its structure — server actions, a browser-side Supabase client used for
reads and writes, Tailwind compiled into the SCSS modules, copy split between a catalog and
components — is what this rebuild replaces. The migrations in `supabase/migrations/` are carried
over verbatim, so the database it runs against is the same database.

## 2. Supabase is split: data through Route Handlers, the browser keeps only auth and Realtime

**Locked 2026-10-21.** *Superseded by #20 and #19: Supabase is gone. Its first half stands — every
read and write is a Route Handler over `server/db/`, and a table's change invalidates query keys.*

Every read and write goes Route Handler → `server/db/*.repo.ts` → a TanStack hook
(`.agents/docs/03-DATA.md` §1). The browser still needs Supabase for two things nothing else can
do: the anonymous session that identifies a visitor, and the Realtime channel that carries table
changes, presence, typing and the emoji rain. Those live in one confined module,
`core/supabase/`, and an ESLint zone keeps `@supabase/supabase-js` out of everywhere except it and
`server/db/` (`.agents/docs/04-FEATURES.md` §4).

The browser sends its session's access token as a bearer token; a handler verifies it before it
reads the body. Row-level security and the triggers stay in the database as the second line.

The argument that was wrong: polling instead of Realtime, to keep Supabase server-only. Presence
and typing are the room's whole feel, and polling them is both slower and costlier.

> A Realtime event invalidates query keys. It never writes into a store or the query cache.

## 3. Hebrew is the default locale and the layout follows it; English is complete

**Locked 2026-10-21.**

The audience writes in Hebrew. `<html lang dir>` comes from the active locale, so every module
uses logical properties (`inline-start`, not `left`). English ships with every string, not just
the landing copy the original translated.

## 4. Dark only, after WhatsApp's dark mode

**Locked 2026-10-21.**

The app is a parody of a WhatsApp group, so it borrows WhatsApp's dark palette on purpose. The
token template's light surfaces and neutral ramp are replaced, not just the brand ramp
(`.agents/docs/DECISIONS.md #25` allows it with a reason; this is the reason). There is no light
theme to keep in contrast with.

## 5. A strings file is Hebrew; its English is a parallel `*.strings.en.ts` typed from it

**Locked 2026-10-21.**

`02 §9` makes a second locale "a parallel set of files". Here the source locale is Hebrew, so
`<Name>.strings.ts` holds the Hebrew and is what `keysOf` derives keys from; `<Name>.strings.en.ts`
beside it is typed `StringsOf<typeof <name>Strings>` (`core/i18n/strings.types.ts`), so a missing
or extra key in the English is a `tsc` error. `core/i18n/messages.ts` assembles one dictionary per
locale from the pairs.

## 6. The locale is a hidden `[locale]` route segment, chosen by cookie, never in the URL

**Locked 2026-10-21.**

Every page lives under `app/[locale]/`; `src/proxy.ts` (next-intl's middleware,
`localePrefix: "never"`, no browser detection) rewrites to it from the locale cookie. A room link
shared into a Hebrew group is the same link for someone who switched to English, and the root
layout stays static under Cache Components because the locale is a param, not a `cookies()` read.
Route Handlers under `app/api/` sit outside it.

The argument that was wrong: reading the cookie in the root layout. Under `cacheComponents` that
is uncached data outside `<Suspense>`, and `<html lang dir>` cannot sit inside one.

## 7. A heatmap cell is a native button inside its feature, not a kit Button or ChoiceGroup

**Locked 2026-10-22.**

The kit forbids a styled raw `<button>` in a feature and a row of `aria-pressed` buttons, because
both are how a second Button and a second radio group get built. The vote heatmap's hour chips and
day tabs are neither: each is a cell of a chart whose colour, count, ticks and flag *are* the
data, and pressing one casts a vote at once rather than filling in a form. Bending `Button` or
`ChoiceGroup` to draw them would put a heatmap's shading into `shared/`.

The argument that was wrong: `ChoiceGroup` with `isClearable`, since a vote is "one hour or none".
Its options are a label and a description; a chip is a tinted tile with a live count, and the day
strip is a set of tabs over it.

> Native buttons are allowed for the cells of a data visualisation inside its feature (today:
> `room/components/VoteHeatmap`). Everything else still uses `Button`, `ChoiceGroup` or a `Link`.

## 8. Presence, typing and the emoji rain are the moment only, held by the room's screen

**Locked 2026-10-22.**

`#2` says a Realtime event invalidates query keys and never writes into a store or the query
cache. That is about the tables: a change there is read again through its handler. Presence,
"… is typing" and the emoji rain are not tables. Nothing stores them, there is nothing to read
again, and they mean nothing a minute later. The room's shell keeps them in its own React state —
who is here, who is typing until when — and hands them to its sections through `RoomContext`.

The argument that was wrong: a zustand store in `store/`, so any screen could read who is online.
Only the room shows it, and a global store would outlive the room it describes.

> Table changes invalidate queries (`#2`). Presence and broadcasts live in the room shell's state
> and die with it; they never reach a store, the query cache or the database.

## 9. Another feature's section reads the room through a shared frame, not the room's context

**Locked 2026-10-23.**

The games are a feature of their own (`04 §1`: their own flag, folder and guide) but they are
sections of the room: their pages sit in the room's `(room)` layout, under its header, gate and
channel. They need three things the room's shell already holds — the room, who this browser is,
and whether it hosts — and a feature never imports another (`01 §1`), so `RoomContext` is out of
reach. `shared/hooks/useRoomFrame.ts` holds those three, provided by `RoomShell` beside its own
context. Its records come from the shared `useRecords`, kept fresh by the room's channel.

The argument that was wrong: fold the games into `room`. It would put four games and their
content inside the room's folder, and the `games` flag would gate nothing of its own.

> A section from another feature reads `useRoomFrame()` — the `Room`, `meId`, `isHost` — and
> never `RoomContext`. Anything more it needs is either shared data with its own query, or a
> reason to widen the frame here first.

## 10. A game's playing pieces are native buttons inside the game

**Locked 2026-10-23.**

`#7` let a chart's cells be native buttons. A game has the same kind of element: the exit button
that jumps away from the pointer, a notification that falls and is popped, an answer that turns
green or red. Each is moved, scaled or coloured by the game every frame, reacts to a press rather
than a click, and *is* the game's state. `Button` would need motion, pointer-down handling and a
dozen one-off looks to draw them, all of which belong to one game.

The argument that was wrong: a `motion(Button)` with a `bare` variant, as the story discs use.
`bare` lays out a visual inside a plain button; it doesn't animate it, and a game piece's look
changes with play.

> A game's playing pieces — the things you play *with* — are native buttons styled in the game's
> own folder. Every control around a game (start, next, another round) is still the kit's
> `Button`, and navigation is a `Link`.

## 11. A link preview is a Route Handler under `/api`, and the room's pages say they are dynamic

**Locked 2026-10-23.**

A shared room link previews as the room's story so far, so the image and the title read the
database on every request. Next's own `opengraph-image.tsx` cannot do that here. Under the hidden
`[locale]` segment (`#6`), Next writes the image's URL with the locale in it (`/he/r/…`), and the
proxy rewrites that to `/he/he/r/…`, a 404. Inside the image route, `next/root-params` is not
supported, so the locale cannot be read the way every page reads it.

So the previews are two Route Handlers, `API_ENDPOINTS.preview(locale)` and
`API_ENDPOINTS.rooms.preview(slug, locale)`, which the proxy never touches. The page's metadata
names them, with the page's own locale in the query, and both draw words from the same place as
the title (`features/room/utils/roomPreview.ts`).

The room's layout reads the room in `generateMetadata`. With Cache Components, Next refuses that
unless the page itself declares that it renders per request; a marker in the layout does not count.
Each page under the room's layout is wrapped in `onEveryRequest`, which renders a `connection()`
marker inside its own `<Suspense>`, so the rest still prerenders. Caching the metadata for seconds
was the wrong turn: Next still rejects `params` read in `generateMetadata`.

> A link preview's image is a Route Handler under `/api`, its locale in the query. A page whose
> layout's metadata reads the database is exported through `onEveryRequest`.

## 12. An unknown room answers 200 with `noindex`, not a 404 status

The room is read inside the layout's `<Suspense>`, so the shell has streamed, with its 200, before
anyone knows the slug is unknown; the not-found page then streams in and Next adds
`<meta name="robots" content="noindex">`, which crawlers treat as a 404. Calling `notFound()` in
`generateMetadata` instead fails: Next 16.4 throws "did not produce a static shell". The other
way to a real 404 is a database read in the proxy on every room request, navigation between tabs
included — a query per click to change a status no person sees.

> An unknown room is the not-found page with `noindex`, at status 200. Don't move the room's read
> out of `<Suspense>` or into the proxy to change that.

## 13. A room is in one language, its host's, read by the proxy and remembered

**Locked 2026-10-23.**

The host's language when they create the room — the landing's, from its switch — is stored on the
room (`rooms.locale`, `he` for rooms made before it) and every page under `/r/<slug>` renders in
it for everyone, the admin page and the games included; the link preview and the `.ics` read it
too. The room has no language switch. A WhatsApp group reads one language, and a host who wrote
their invitation in English should not have the room greet the group in Hebrew because one
visitor's cookie says so.

The locale is the hidden `[locale]` segment (`#6`), which only the proxy chooses, so the proxy
reads the room's language (`findRoomLocale`). That is the database read in the proxy `#12` turned
down — but here it is once per room per server, not per click: a room's language never changes,
so the answer is kept in memory. An unknown slug is not remembered and falls back to the cookie,
so the not-found page is in the visitor's language; a failed read does the same rather than fail
the page.

> A room's pages are in the room's language, chosen by the proxy from `rooms.locale`. Don't put
> a language switch inside the room, and don't read the locale cookie on a room route.

## 14. A room's words follow its reason for leaving; its colours do not

**Locked 2026-10-23.**

The host's reason — fired, quit, fed up, or none — is the room's theme (`shared/utils/roomTheme.ts`):
its stories, its question, its wall's intro, its wait and exit lines, its emoji, and its link's
description. No reason keeps the classic words. The values are the reasons', so a string
`select`s on a theme exactly as it does on a reason, and a missing branch falls to the classic
words.

A palette per theme was built and taken out at the owner's request: every room stays WhatsApp
green, which is the parody (`#4`).

> A theme changes words, stories and emoji — never the tokens. Branch a string on `theme`; don't
> re-hue a room.

## 15. A write route is rate-limited in Postgres, by one atomic function, not a second service

**Locked 2026-10-26.** *Superseded by #21: the same limiter, in MySQL, as one statement.*

The write routes count callers in the database the app already has: a `public.rate_limits` table
(a key, a fixed window's start, a count) that no client role can read or write, and one
`security definer` function, `hit_rate_limit(key, window_seconds, max)`, that takes the hit and
answers whether it is within budget in a single upsert — so two requests at once can't both slip
under. It is called through `db()` from one repo in `server/db/` (`01 §8`, `#10`), and the
nightly `pg_cron` cleanup clears the windows that have passed.

Upstash was the alternative: faster, and built for this. It was turned down because it is a
second service with its own keys, account and outage, for a party app whose writes are a handful
a minute; one round-trip to Supabase is the cost every write route already pays. If the database
ever becomes the bottleneck, the limiter is one repo to swap.

The key is the caller's session (`auth.uid()`) on every route that has one, and the IP — Vercel's
`x-forwarded-for`, first entry — on `POST /api/rooms`, which has none. A limiter that cannot
reach the database fails the request with `upstream_failed`, as every other read does; it does
not wave the write through.

> Rate-limit a write route through the one `server/db/` repo over `hit_rate_limit`. Don't add a
> second store, keep a count in memory (a Vercel function has no shared memory), or let a failed
> limiter pass the write.

## 16. The CSP is static, from `next.config.ts`, with inline scripts allowed

**Locked 2026-10-26.**

Every response carries a Content-Security-Policy, `frame-ancestors 'none'` (and `X-Frame-Options:
DENY`), `Referrer-Policy: no-referrer`, `nosniff` and a `Permissions-Policy` that turns off what the
app never asks for. The policy holds scripts, styles, fonts and images to this origin, lets the
browser reach only Supabase (https for auth, wss for Realtime), and frames nothing.

A nonce-based policy was the stricter alternative and was turned down: a nonce is made per
request, and Cache Components prerender a static shell that can't carry one — Next's own guide
says partial prerendering and nonces don't mix. So `script-src` allows `'unsafe-inline'`, which
Next's hydration scripts need. What the policy still does is stop any script, frame or connection
to an origin not named in it, and stop the app being framed. React escaping user text stays the
first line against XSS; this is the second.

> Add an origin to the CSP in `next.config.ts` when the browser must reach it — never loosen
> `default-src`, and don't add a nonce without giving up Cache Components first.

## 17. No captcha on sign-in

**Locked 2026-10-26.** *Still no captcha, but its reasons are #20's now: Supabase and its limit on
anonymous sign-ins are gone, and the app's own budget for new browsers stands in for it.*

The Turnstile check before anonymous sign-in, ported from the original and off for want of a key,
is gone: the widget (`core/supabase/captcha.ts`), its site key and its place in the CSP. Abuse is
held by the write routes' budgets (#15) and Supabase's own limit of 30 anonymous sign-ins an hour
from one address. With one Supabase project, which is production, a captcha would also leave the
tests unable to sign in.

> Don't add a captcha back without a second Supabase project to test against. Tests make their
> sessions with the secret key (`server/db/test-sessions.ts`), not by signing in.

## 18. `next build` runs webpack

**Locked 2026-11-30.**

The app also deploys to Hostinger. There, `next build` on Turbopack sat at "Creating an optimized
production build ..." until Hostinger's 15-minute build limit killed it, with no error. Turbopack
runs webpack-style loaders (Sass, PostCSS) in Node child processes it reaches over a local port,
and Hostinger's build servers block local ports. The same hang reproduces anywhere with loopback
TCP connections dropped; with webpack, the build passes.

Turbopack's `turbopackPluginRuntimeStrategy: "workerThreads"` avoids the port too, and was turned
down: Next silently falls back to child processes on Node 24.13.1 and newer, so moving Hostinger
to Node 24 would bring the hang back. Hostinger's own guide also requires webpack for Next.js
16.3.3 and newer, whose native compiler needs glibc 2.30; on an older build server, webpack runs on
the WASM compiler, which Turbopack can't.

`next dev` stays on Turbopack. Only the production build changed.

> Don't drop `--webpack` from `build` without building in a Linux container whose loopback TCP
> connections are dropped (`iptables -A OUTPUT -o lo -p tcp --syn -j DROP`, with `NET_ADMIN`).

## 19. Live updates are server-sent events from one process's memory

**Locked 2026-11-30.** Supersedes how `#2` and `#8` reach the browser — Supabase Realtime —
not what they say.

The app moved to Hostinger's MySQL, which has no Realtime. Each screen open on a room now holds
one stream, `GET /api/rooms/[slug]/live`, and the room's bus (`server/live/room-bus.ts`) sends
down it that a table changed, who is here, who is typing, and the emoji rain. A screen sends its
own presence, typing and emoji with `POST` to the same URL. The bus is a map in the Node process:
every write and every stream of a room meet there because Hostinger runs the app as one process.

Turned down: polling, which makes the typing line and the rain a second late and reads the room
every few seconds per screen; WebSockets, which Next's route handlers don't serve without a custom
server; a hosted pub/sub (Ably, Pusher), a second service and a second bill for one small app;
MySQL as the bus, polled by every process, for scaling the app doesn't need.

Presence is the streams' own: a screen is here from its `here` signal until its stream closes, so
a closed tab leaves without a goodbye message. The name shown is the player's in the room, read on
the server; the body never names anyone.

> Don't run the app as more than one process — PM2 cluster mode, a second Hostinger instance —
> without replacing the in-memory bus first: a write in one process would reach only the screens
> streaming from it.

## 20. The data is Hostinger's MySQL, and the app signs browsers in itself

**Locked 2026-11-30.** Supersedes #2, and the reasons behind #17.

The app runs on Hostinger alone, against the MySQL database hPanel gives it; Vercel and Supabase
are gone, and the Supabase project's rooms with them. Every read and write is still a Route
Handler over one repo in `server/db/`, now with `mysql2` (`client.ts`). The schema is
`server/db/migrations/`, applied by the app itself on its first query, under a lock — Hostinger
gives the app a database, not a migration step. Each rule Postgres held in row-level security,
triggers and functions is a condition of the statement that writes, so nothing slips between a
check and the write; the tests run them on MySQL 8.4, MariaDB 10.11 and MariaDB 11.4.

A browser is who its session cookie says: `goodbye_session`, httpOnly and SameSite=Lax, 32 random
bytes of which only the SHA-256 is stored. `POST /api/me/session` makes a user on first join, 30
an hour per address, as Supabase allowed anonymous sign-ins. A write from another origin is
refused before its body is read. A login code signs another browser in as the same player
(`POST /api/me/sign-in`); a new code ends the player's other sessions but not this one, so the
re-sign-in dance a Supabase password needed is gone.

Turned down: keeping Supabase Auth beside MySQL, a second service whose user ids the tables can't
reference; a JWT, which can't be ended by "not you?" or a new code.

> Read a caller with `requireCaller` (`server/auth/session.ts`), which checks the origin and the
> session, before the body. A repo trusts only the `userId` it is handed. Rows that need cleaning
> up are cleaned by `server/jobs/cleanup.ts`, not by a cron the host would have to run.

## 21. A write route is rate-limited in MySQL, by one statement

**Locked 2026-11-30.** Supersedes #15. *Which address keys a budget is superseded by #22: on
Hostinger the first `x-forwarded-for` entry is the client's own.*

The budgets are #15's, counted in `rate_limits` (a key, a fixed window's start, a count) by one
`INSERT … ON DUPLICATE KEY UPDATE hits = LAST_INSERT_ID(hits + 1)`: the count is taken and read
back in one statement, so two requests at once can't both slip under. The repo is
`server/db/rate-limits.repo.ts`; the clean-up timer clears windows over a day old. A limiter that
can't reach the database fails the write with `upstream_failed`.

The key is the caller's user id on every route that has a session, and the address —
`x-forwarded-for`, first entry — on the routes that don't: new rooms, new browsers, and sign-in by
code, which is also counted per player it signs in as. That entry is the client's own on Vercel,
whose proxy overwrites the header; on Hostinger it has to be checked against a request that sends
its own (plan 33.4).

> Rate-limit a write route through `requireWithinLimit`. Don't add a second store, keep a count
> in memory, or let a failed limiter pass the write.

## 22. A caller's address is the one Hostinger's CDN saw: `x-real-ip`, or the last forwarded entry

**Locked 2026-11-30.** Supersedes how #21 reads an address.

Hostinger's CDN (`server: hcdn`) keeps whatever `x-forwarded-for` the client sent and appends the
address that connected to it, and sets `x-real-ip` to that address (Hostinger's support article
"Hostinger CDN: Visitor IP addresses in logs and analytics"). Checked on the live site: thirty
failed sign-ins under one made-up first entry spent that entry's budget, and a fresh made-up entry
was let straight through, so the budgets by address (new rooms, new browsers, sign-in by code)
were the client's to dodge. `callerIp` now reads `x-real-ip`, then the last entry. Next only fills
the header in when it is missing, and never appends to it.

Turned down: Express-style "trust every proxy", which is the first entry again. If Cloudflare or
another proxy is ever put in front of Hostinger's CDN, both headers carry that proxy's address and
every visitor shares one budget: read its client-address header there instead.

> Key a budget by address through `callerIp` alone. Never read the first `x-forwarded-for` entry:
> it is whatever the client wrote.


## 23. Hostinger deploys the `production` branch, which only a green CI run moves

**Locked 2026-11-30.**

Until now hPanel deployed every push to `main`, and CI's result reached no one: a commit that
failed `next build` went live as surely as one that passed. Now hPanel deploys `production`, and
the `release` job in `.github/workflows/verify.yml` is the only thing that moves it — to a commit
pushed to `main`, after `verify`, `build`, `test-db` and `e2e` have all passed on that commit. It
only fast-forwards: a slower, older run never moves `production` back, and a `production` that has
left `main`'s line fails the job rather than being overwritten.

The owner still pushes straight to `main`. A rollback is `production` reset by hand to an older
green commit (`git push --force origin <sha>:production`); the next green push to `main` moves it
on again, so the fix goes to `main` as usual.

Turned down: a protected `main` behind pull requests, which holds every one-line change to a PR
for one person working alone; and deploying from CI over SSH or Hostinger's API, which would put a
deploy key in GitHub's secrets for what hPanel's own branch setting already does.

> Never point hPanel at `main` again, and never push to `production` except to roll back. A commit
> reaches the live site by passing CI on `main`.

## 24. An IPv6 caller is budgeted by its /64, not its whole address

**Locked 2026-11-30.** Narrows how #22 keys a budget; which header it reads stands.

The budgets kept by address — new rooms, new browsers, sign-in by code — counted an IPv6 caller
by its full address. A network hands one home or one phone a /64, which holds 2^64 addresses, and
a device can pick a new one whenever it likes, so "five rooms an hour" was five per address and
as many addresses as the caller cared to use. `callerIp` now answers an IPv6 address's /64
(`addressKey`), so the whole block is one caller; an IPv4 address, and one written as IPv6
(`::ffff:1.2.3.4`), is kept as it is.

Turned down: a /48 or /56, which some providers give a whole household or business, and which on
a mobile network can hold many unrelated phones — the CGNAT problem plan 38.3 already watches for
IPv4, made worse. The /64 is the smallest block a single owner always controls.

> Key a budget by address through `callerIp`, which keys IPv6 by its /64. Never key one by a whole
> IPv6 address.

## 25. UptimeRobot watches `/api/health`, and emails the owner

**Locked 2026-12-01.** Plan 36.4.

The site is one Node process on Hostinger (#19), with no error service (phase 26), so nothing
told the owner it was down but a guest. An outside check now asks `/api/health` every five
minutes, UptimeRobot's free tier, and emails the owner when it answers anything but 2xx or doesn't
answer: the process down, the database not answering in 2s, or a migration missing (all 503).

The check reads a public URL; the app sends nothing anywhere, so phase 26's "no outside error
service" stands. `/api/health` answers `HEAD` as it does `GET`, for a check that asks that way,
and is never cached, so the CDN can't answer for a process that has stopped.

Turned down: Better Stack (more to set up, for features one owner doesn't need); a cron on
Hostinger itself, which goes down with the host it watches.

> Point the check at `/api/health`, never at a page: a page can render from a static shell while
> the database is down.
