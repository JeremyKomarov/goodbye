import "server-only";
import { API_ERROR_CODES, ApiError } from "@/core/api/api-error";
import { sql, transaction } from "./client";
import { logError } from "@/server/log";

// The people in a room: `players`, one row per user who joined. A name is unique in its room, and
// the host's name is theirs alone — on every device they host from (savePlayerName).

export interface PlayerRecord {
  userId: string;
  displayName: string;
}

interface PlayerRow {
  user_id: string;
  display_name: string;
}

const failed = (error: unknown): never => {
  if (error instanceof ApiError) throw error;
  logError("db players.repo", error);
  throw new ApiError(API_ERROR_CODES.upstream_failed, 502);
};

/** "  Dana   Levi " and "dana levi" are the same name. */
const sameName = (a: string, b: string) => {
  const norm = (name: string) => name.trim().replace(/\s+/g, " ").toLowerCase();
  return norm(a) === norm(b);
};

/** Everyone who has joined the room, oldest first. */
export async function listPlayers(roomId: string): Promise<PlayerRecord[]> {
  const rows = await (await sql())
    .rows<PlayerRow>(
      "SELECT user_id, display_name FROM players WHERE room_id = ? ORDER BY created_at, user_id",
      [roomId],
    )
    .catch(failed);
  return rows.map((row) => ({ userId: row.user_id, displayName: row.display_name }));
}

/** Whether the user has joined the room. */
export async function isPlayer(roomId: string, userId: string): Promise<boolean> {
  const rows = await (await sql())
    .rows("SELECT 1 FROM players WHERE room_id = ? AND user_id = ?", [roomId, userId])
    .catch(failed);
  return rows.length > 0;
}

/** The user's name in the room, or null if they have not joined it. */
export async function findPlayerName(roomId: string, userId: string): Promise<string | null> {
  const rows = await (await sql())
    .rows<Pick<PlayerRow, "display_name">>(
      "SELECT display_name FROM players WHERE room_id = ? AND user_id = ?",
      [roomId, userId],
    )
    .catch(failed);
  return rows[0]?.display_name ?? null;
}

/**
 * Joins the room under `name`, or renames the user if they already have. The name must be free —
 * no other player has it, and it is not the host's unless this user is one of the host's devices
 * (who may share it with the others) — or `name_taken`, 409. The room's row is held throughout, so
 * two people can't take one name at once.
 */
export async function savePlayerName(
  roomId: string,
  userId: string,
  name: string,
): Promise<PlayerRecord> {
  await transaction(async (tx) => {
    const [room] = await tx.rows<{ host_name: string }>(
      "SELECT host_name FROM rooms WHERE id = ? FOR UPDATE",
      [roomId],
    );
    if (!room) throw new ApiError(API_ERROR_CODES.not_found, 404);
    const hosts = new Set(
      (
        await tx.rows<{ user_id: string }>("SELECT user_id FROM room_hosts WHERE room_id = ?", [
          roomId,
        ])
      ).map((row) => row.user_id),
    );
    const joiningHost = hosts.has(userId);
    const others = await tx.rows<PlayerRow>(
      "SELECT user_id, display_name FROM players WHERE room_id = ? AND user_id <> ?",
      [roomId, userId],
    );
    const taken =
      others.some(
        (other) => sameName(other.display_name, name) && !(joiningHost && hosts.has(other.user_id)),
      ) ||
      (!joiningHost && sameName(room.host_name, name));
    if (taken) throw new ApiError(API_ERROR_CODES.name_taken, 409, "name");

    await tx.run(
      `INSERT INTO players (room_id, user_id, display_name) VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE display_name = ?`,
      [roomId, userId, name, name],
    );
  }).catch(failed);
  return { userId, displayName: name };
}
