# `server/` — server-only modules

Reached from Route Handlers, layouts and the proxy — never from `features/`, `shared/`, `core/` or
`store/` (ESLint). Every file starts with `import "server-only"`. The rule: `node .agents/cli.mjs
rule 01 8`.

| Path | What | Rule |
|---|---|---|
| `api/error-response.server.ts` | `apiError(code, { route })`, `handlingApiErrors(route, fn)` — which also sets `PRIVATE_ANSWER` (`private, no-store`) on any answer whose handler set no `Cache-Control`, and logs a line for each 5xx and each answer slower than `SLOW_ANSWER_MS` (2s): `[goodbye] api <status> <method> <route> <ms>ms`. | Every Route Handler is wrapped; a failure is a code from `core/api`. An answer meant for a shared cache (a link preview) sets its own `Cache-Control`. |
| `api/exit-summary.server.ts` | `exitSummary(room)` — the votes counted and tallied, every goodbye counted, the most reacted one (the earliest of a tie), as `ExitSummaryDto`. | The summary handler. |
| `api/health.server.ts` | `healthReport(now)` → `HealthDto` — `status`, `commit`, `uptime`, `database` (`ms`, `migrations`), `live` (`rooms`, `streams`); `unavailable` (503) when the database misses `DATABASE_DEADLINE_MS` (2s) or a migration is missing, its cause logged once; one check serves every ask for `CHECK_REUSED_MS` (5s). | `GET`/`HEAD /api/health` alone, which no screen reads: the uptime check's and the runbook's. Never a host, user, password or room in it. |
| `api/rate-limit.server.ts` | `RATE_BUDGETS` — each write route's budget, `session` (new users, by IP) among them; `requireWithinLimit(budget, who)` — one hit on a `RateBudget` (`name`, `windowSeconds`, `max`), `rate_limited` once it is spent; `callerIp(request)` — the address Hostinger's CDN saw, as a budget key: `x-real-ip`, else the last `x-forwarded-for` entry, never the first, which the client writes (docs/DECISIONS.md #22); `addressKey(address)` — IPv4 as it is, IPv6 by its /64 (docs/DECISIONS.md #24). | Every write route, after `requireCaller` (keyed by `userId`) or, with no session, by `callerIp` (docs/DECISIONS.md #21, #22, #24). A failed count fails the write. |
| `api/room-snapshot.server.ts` | `roomSnapshot(room)` — the room and its players, hosts and votes as `RoomSnapshotDto`; `toRoomDto`. | Every handler that answers with the room builds it here. |
| `auth/admin-token.ts` | `newAdminToken`, `hashToken`, `tokenMatches` (constant-time). | Only the hash is stored; the token itself is shown once, to the host. |
| `auth/admin.ts` | `requireAdmin(request, slug)` → the room, for a request with its admin token in `ADMIN_TOKEN_HEADER`; `forbidden` otherwise. | First line of every host-only handler. |
| `auth/session.ts` | `requireCaller(request)` → `{ userId, sessionHash }` — `forbidden` for a write from another origin, `unauthorized` with no live session; `currentCaller` (null instead of throwing), `isSameOrigin`, `sessionToken`; `startSession(userId)` → the cookie's value; `withSessionCookie` / `withoutSessionCookie`; `SESSION_COOKIE`. | First line of every handler that acts as someone, before the body is read. The cookie is httpOnly and SameSite=Lax; only its SHA-256 is stored. Pass `userId` on to the repo — it is the only identity a repo trusts. |
| `auth/test-sessions.ts` | `testSession()` → `{ userId, cookie }`, a user signed in the way `POST /api/me/session` does it, without its IP budget; `deleteTestUsers(ids)`. | The `*.db.test.ts` files alone. |
| `auth/login-code.ts` | `newLoginCode()` — six characters from `LOGIN_CODE_ALPHABET`; `loginCodeMatches(typed, saved)` — however it was typed, constant-time. | Made only by `POST /api/me/login-code`; matched only by `POST /api/me/sign-in`, under `RATE_BUDGETS.signInByIp` and `signInAsUser`. |
| `live/room-bus.ts` | The rooms' live streams, in this process's memory (docs/DECISIONS.md #19): `openStream(roomId, send)` → its id (`hello` and `presence` first; null when `isFull`), `closeStream`, `hasStream`; `announce(roomId, table)`; `showHere(roomId, stream, peer \| null)`; `signalTyping`, `rainEmoji` → a `SignalResult` (to the other streams only, `SIGNALS_PER_SECOND` each); `MAX_STREAMS_PER_ROOM`; `liveCounts()` — rooms with a stream, and streams, for `/api/health`. | `GET`/`POST /api/rooms/[slug]/live` open streams and carry signals; every handler that writes to a room announces its table after the write, and only when something changed (`finalizeRoom`'s `locked`, an admin action that returned a new room). The map is on `globalThis`, shared by every route module. |
| `log.ts` | `logInfo(what, …)`, `logError(what, …)` — a line in the server's log under `LOG_PREFIX` (`[goodbye]`). | Every line the server writes goes through it, so hPanel's log can be searched for the app's own. No `console.*` elsewhere in `server/`. |
| `jobs/cleanup.ts` | `startCleanup()` — the database's clean-up (`deleteExpired`) a minute after the server starts, then every six hours, once per process; `runCleanup(now)` — one run, logged, a failure logged and not thrown. | Started by `src/instrumentation.ts` on the Node server, and nowhere else. |
| `og/card.server.tsx` | `renderCard(locale, { pill, lines, badge })` — the 1200×630 link preview in Karantina, each line in visual order; the tokens' colours copied in, since there is no stylesheet. | The two preview handlers (docs/DECISIONS.md #11). |
| `db/` | The database: the client and one `*.repo.ts` per table group. | The only place `mysql2` is imported in the app. |


## Keep this file current

Adding, changing, or removing anything in this folder updates this file in the same change.
