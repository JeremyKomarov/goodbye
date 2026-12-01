import "server-only";
import { API_ERROR_CODES, ApiError } from "@/core/api/api-error";
import { sql } from "./client";
import { logError } from "@/server/log";

// Which users are the room's host: `room_hosts`, one row per device the host has opened the room
// on. Hosts don't vote. Only the server writes here, after it checks the admin token.

const failed = (error: unknown): never => {
  logError("db hosts.repo", error);
  throw new ApiError(API_ERROR_CODES.upstream_failed, 502);
};

/** The host's user ids — one per device they have opened the room on. */
export async function listHostIds(roomId: string): Promise<string[]> {
  const rows = await (await sql())
    .rows<{ user_id: string }>("SELECT user_id FROM room_hosts WHERE room_id = ?", [roomId])
    .catch(failed);
  return rows.map((row) => row.user_id);
}

/** Records `userId` as one of the room's host devices. Idempotent: a second claim changes nothing. */
export async function addHost(roomId: string, userId: string): Promise<void> {
  await (await sql())
    .run(
      // Not INSERT IGNORE, which would also swallow a missing room or user.
      "INSERT INTO room_hosts (room_id, user_id) VALUES (?, ?) ON DUPLICATE KEY UPDATE room_id = room_id",
      [roomId, userId],
    )
    .catch(failed);
}
