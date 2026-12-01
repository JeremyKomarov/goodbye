# Now

The working file. **One step at a time, rewritten as the work moves** — not appended to.
`npm run guard` fails if this disagrees with the `[~]` step in the phase files.

**Step:** 35.1 — every per-visitor API answer says `Cache-Control: private, no-store`
**Since:** 2026-11-30
**State:** 35.1–35.5's code is on `private-stays-private`. Left: deploy, then 35.1–35.3 checked on the live site (the CDN's headers, HSTS, a WhatsApp card).
**Blocked by:** the merge and deploy of `private-stays-private`.

---

`—` in **Step** means idle: no phase file has a `[~]` step. Otherwise **Step** is the id of the
one step marked `[~]`, and **State** is what is done of it and what is left, in a line or two.
See [`../.agents/docs/05-WORKFLOW.md`](../.agents/docs/05-WORKFLOW.md) §2.
