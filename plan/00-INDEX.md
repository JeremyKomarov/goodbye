# Plan

The table of contents. **Status only — never content.** Every detail lives in the phase file.

`npm run guard` fails if this table and the files in `plan/` disagree.

| #   | Phase                                                     | Status      | File                                                       |
| --- | --------------------------------------------------------- | ----------- | ---------------------------------------------------------- |
| 01  | Foundation                                                | done        | [01-foundation.md](01-foundation.md)                       |
| 02  | UI kit                                                    | done        | [02-ui-kit.md](02-ui-kit.md)                               |
| 03  | Data layer                                                | done        | [03-data.md](03-data.md)                                   |
| 04  | Landing                                                   | done        | [04-landing.md](04-landing.md)                             |
| 05  | Room core                                                 | done        | [05-room-core.md](05-room-core.md)                         |
| 06  | Wall & presence                                           | done        | [06-wall.md](06-wall.md)                                   |
| 07  | Admin                                                     | done        | [07-admin.md](07-admin.md)                                 |
| 08  | Games                                                     | done        | [08-games.md](08-games.md)                                 |
| 09  | Finale & sharing                                          | done        | [09-finale.md](09-finale.md)                               |
| 10  | Room language                                             | done        | [10-room-language.md](10-room-language.md)                 |
| 11  | Room themes                                               | done        | [11-room-themes.md](11-room-themes.md)                     |
| 12  | Polish                                                    | done        | [12-polish.md](12-polish.md)                               |
| 13  | Who hasn't voted                                          | done        | [13-vote-reminder.md](13-vote-reminder.md)                 |
| 14  | The host's page, live                                     | done        | [14-live-admin.md](14-live-admin.md)                       |
| 15  | The host's page and the room, tested end to end           | done        | [15-admin-e2e.md](15-admin-e2e.md)                         |
| 16  | A deletion reaches its own room only                      | done        | [16-room-deletes.md](16-room-deletes.md)                   |
| 17  | End to end on every push, and no test room left behind    | done        | [17-e2e-in-ci.md](17-e2e-in-ci.md)                         |
| 18  | The host's page without Refresh, and Lighthouse again     | done        | [18-admin-tidy.md](18-admin-tidy.md)                       |
| 19  | The goodbyes, played back                                 | done        | [19-goodbye-replay.md](19-goodbye-replay.md)               |
| 20  | Something went wrong, said in the reader's language       | done        | [20-error-screen.md](20-error-screen.md)                   |
| 21  | Errors reported, not just shown                           | done        | [21-error-reporting.md](21-error-reporting.md)             |
| 22  | The games, played end to end                              | done        | [22-games-e2e.md](22-games-e2e.md)                         |
| 23  | On the home screen                                        | done        | [23-install.md](23-install.md)                             |
| 24  | The features' logic, tested                               | done        | [24-feature-tests.md](24-feature-tests.md)                 |
| 25  | A deletion reaching its own room, checked live            | done        | [25-room-deletes-live.md](25-room-deletes-live.md)         |
| 26  | No Sentry                                                 | done        | [26-no-sentry.md](26-no-sentry.md)                         |
| 27  | A new login code never strands a browser                  | done        | [27-login-code-resign.md](27-login-code-resign.md)         |
| 28  | A script can't flood a room, or the database              | done        | [28-abuse-hardening.md](28-abuse-hardening.md)             |
| 29  | No captcha, and tests that don't spend anonymous sign-ins | done        | [29-sign-in-captcha.md](29-sign-in-captcha.md)             |
| 30  | MySQL holds the data                                      | done        | [30-mysql-data.md](30-mysql-data.md)                       |
| 31  | The app's own session replaces Supabase Auth              | done        | [31-own-sessions.md](31-own-sessions.md)                   |
| 32  | Live updates over server-sent events                      | done        | [32-live-over-sse.md](32-live-over-sse.md)                 |
| 33  | Supabase is gone, Hostinger is the only host              | done        | [33-hostinger-only.md](33-hostinger-only.md)               |
| 34  | Only a green commit reaches the live site                 | done        | [34-release-gate.md](34-release-gate.md)                   |
| 35  | A visitor's data stays with that visitor                  | done        | [35-private-stays-private.md](35-private-stays-private.md) |
| 36  | Know it is up, and which commit is live                   | done        | [36-health-and-uptime.md](36-health-and-uptime.md)         |
| 37  | The data survives a bad day                               | not started | [37-backups-and-runbook.md](37-backups-and-runbook.md)     |
| 38  | One process holds a full room, and a script can't fill it | not started | [38-capacity.md](38-capacity.md)                           |
| 39  | Real phones, WhatsApp's browser, and screen readers       | not started | [39-real-phones.md](39-real-phones.md)                     |
| 40  | Guests know what is kept, and a host can delete the room  | not started | [40-privacy.md](40-privacy.md)                             |
| 41  | No published advisory reaches the live site               | done        | [41-advisories.md](41-advisories.md)                       |
| 42  | A deadlock is tried again, not answered 502               | done        | [42-deadlock-retry.md](42-deadlock-retry.md)               |
| 43  | The build logs no failure that didn't happen             | in progress | [43-build-log.md](43-build-log.md)                         |

**Now:** 43 · **Next:** 37

The step inside that phase, and how it is going, live in [`NOW.md`](NOW.md) — this line stays
phase-level. `guard` fails if the two disagree.

Statuses are exactly: `not started`, `in progress`, `done`.

Add a phase with the `new-phase` playbook — it writes the file and this row together.
How to size one: `node .agents/cli.mjs rule 05 1`.
