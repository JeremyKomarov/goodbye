import "server-only";
import { sql } from "./client";

// What is kept, and for how long — the rules the original ran nightly in Postgres (pg_cron), with
// the two tables it didn't have. Run by `server/jobs/cleanup.ts`; each delete is safe to repeat.

const DAY_MS = 86_400_000;

export const RETENTION = {
  /** A room the host left goes this long after the exit, with everything in it. */
  exitedRoomDays: 30,
  /** Any room goes this long after it was made, exited or not. */
  roomDays: 60,
  /** A user in no room goes once they are this old, with their sessions and code. */
  userDays: 30,
  /** A session goes when its cookie would have expired (server/auth/session.ts). */
  sessionDays: 400,
  /** A rate-limit window; the longest is an hour. */
  rateLimitDays: 1,
} as const;

export interface CleanupCounts {
  rooms: number;
  users: number;
  sessions: number;
  rateLimits: number;
}

/** Deletes everything past its time, as of `now`; how many rows of each went. */
export async function deleteExpired(now = new Date()): Promise<CleanupCounts> {
  const db = await sql();
  const ago = (days: number) => new Date(now.getTime() - days * DAY_MS);
  const rooms = await db.run(
    "DELETE FROM rooms WHERE (status = 'exited' AND exited_at < ?) OR created_at < ?",
    [ago(RETENTION.exitedRoomDays), ago(RETENTION.roomDays)],
  );
  // After the rooms, so their players are no longer anyone's room.
  const users = await db.run(
    `DELETE FROM users WHERE created_at < ?
       AND NOT EXISTS (SELECT 1 FROM players p WHERE p.user_id = users.id)
       AND NOT EXISTS (SELECT 1 FROM room_hosts h WHERE h.user_id = users.id)`,
    [ago(RETENTION.userDays)],
  );
  const sessions = await db.run("DELETE FROM sessions WHERE created_at < ?", [
    ago(RETENTION.sessionDays),
  ]);
  const rateLimits = await db.run("DELETE FROM rate_limits WHERE window_start < ?", [
    ago(RETENTION.rateLimitDays),
  ]);
  return {
    rooms: rooms.affectedRows,
    users: users.affectedRows,
    sessions: sessions.affectedRows,
    rateLimits: rateLimits.affectedRows,
  };
}
