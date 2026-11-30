// Before a run that writes (`npm run e2e`, `npm run test:db`): deletes the test rooms an earlier
// run left behind when it was killed before its own clean-up — every one is "… — delete me" — and
// the users who were only in them. A room under an hour old may be a run in progress, so it stays.
// Without a database nothing was written, and nothing is swept.
import { closeDatabase, hasDatabase, rows, run } from "./database";

const TEST_ROOM = "%— delete me";
const HOUR_MS = 3_600_000;

export default async function sweepTestRooms() {
  if (!hasDatabase()) return;
  try {
    // A database the app has never queried (CI's, every run) has no tables yet: nothing to sweep.
    // Asked, not caught: under Vitest's globalSetup, the "no such table" error's stack trace
    // crashes Vite's source-map lookup ("code.charCodeAt is not a function") and the whole run.
    const [roomsTable] = await rows<{ found: number }>(
      "SELECT COUNT(*) AS found FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'rooms'",
    );
    if (!roomsTable?.found) return;
    const rooms = await rows<{ id: string }>(
      "SELECT id FROM rooms WHERE group_name LIKE ? AND created_at < ?",
      [TEST_ROOM, new Date(Date.now() - HOUR_MS)],
    );
    if (!rooms.length) return;
    const ids = rooms.map((room) => room.id);
    const players = await rows<{ user_id: string }>(
      "SELECT DISTINCT user_id FROM players WHERE room_id IN (?)",
      [ids],
    );
    await run("DELETE FROM rooms WHERE id IN (?)", [ids]);
    const userIds = players.map((player) => player.user_id);
    if (userIds.length)
      await run(
        "DELETE FROM users WHERE id IN (?) AND NOT EXISTS (SELECT 1 FROM players p WHERE p.user_id = users.id)",
        [userIds],
      );
    console.log(`sweep: ${ids.length} leftover test room(s) deleted`);
  } finally {
    await closeDatabase();
  }
}
