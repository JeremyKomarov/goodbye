import "server-only";
import { API_ERROR_CODES, ApiError } from "@/core/api/api-error";
import { ROOM_STATUSES } from "@/core/constants/room.const";
import { sql } from "./client";
import { logError } from "@/server/log";

// The votes: `votes`, at most one per player per room, each the start of an hour slot. Which
// hours are the room's is the vote handler's to check (`allSlots`); who may vote, and until when,
// is checked here, in the statement that writes the vote.

export interface VoteRecord {
  userId: string;
  slotStart: string;
}

const failed = (error: unknown): never => {
  if (error instanceof ApiError) throw error;
  logError("db votes.repo", error);
  throw new ApiError(API_ERROR_CODES.upstream_failed, 502);
};

/** Every vote cast in the room. */
export async function listVotes(roomId: string): Promise<VoteRecord[]> {
  const rows = await (await sql())
    .rows<{ user_id: string; slot_start: Date }>(
      "SELECT user_id, slot_start FROM votes WHERE room_id = ?",
      [roomId],
    )
    .catch(failed);
  return rows.map((row) => ({ userId: row.user_id, slotStart: row.slot_start.toISOString() }));
}

/**
 * Casts or moves the user's vote, if the room is still voting, the hour is on or after the close,
 * and the user is a player who is not the host — otherwise `forbidden`.
 */
export async function saveVote(roomId: string, userId: string, slotStart: string): Promise<void> {
  const now = new Date();
  const slot = new Date(slotStart);
  const { affectedRows } = await (await sql())
    .run(
      `INSERT INTO votes (room_id, user_id, slot_start, updated_at)
       SELECT r.id, ?, ?, ? FROM rooms r
       WHERE r.id = ? AND r.status = ? AND r.voting_closes_at > ? AND r.voting_closes_at <= ?
         AND EXISTS (SELECT 1 FROM players p WHERE p.room_id = r.id AND p.user_id = ?)
         AND NOT EXISTS (SELECT 1 FROM room_hosts h WHERE h.room_id = r.id AND h.user_id = ?)
       ON DUPLICATE KEY UPDATE slot_start = ?, updated_at = ?`,
      [userId, slot, now, roomId, ROOM_STATUSES.voting, now, slot, userId, userId, slot, now],
    )
    .catch(failed);
  if (affectedRows === 0) throw new ApiError(API_ERROR_CODES.forbidden, 403);
}

/** Takes the user's vote back while the room is still voting. Nothing to take back is not an error. */
export async function withdrawVote(roomId: string, userId: string) {
  await (await sql())
    .run(
      `DELETE v FROM votes v JOIN rooms r ON r.id = v.room_id
       WHERE v.room_id = ? AND v.user_id = ? AND r.status = ? AND r.voting_closes_at > ?`,
      [roomId, userId, ROOM_STATUSES.voting, new Date()],
    )
    .catch(failed);
}

/** Drops one user's vote — the host's, cast before the room knew them as its host. */
export async function deleteVoteOf(roomId: string, userId: string) {
  await (await sql())
    .run("DELETE FROM votes WHERE room_id = ? AND user_id = ?", [roomId, userId])
    .catch(failed);
}
