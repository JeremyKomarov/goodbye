import "server-only";
import { API_ERROR_CODES, ApiError } from "@/core/api/api-error";
import type { ReactionEmoji } from "@/core/constants/room.const";
import { sql } from "./client";
import { logError } from "@/server/log";

// The farewell wall: `wall_messages` (under the poster's player name, one message per player per
// 3 seconds) and `wall_reactions`, one per person per message.

/** The wall shows this many of the newest messages. */
export const WALL_LIMIT = 200;

/** A player posts at most once in this long. */
const POST_GAP_MS = 3000;

export interface WallMessageRecord {
  id: number;
  userId: string;
  displayName: string;
  body: string;
  createdAt: string;
}

export interface WallReactionRecord {
  messageId: number;
  userId: string;
  emoji: ReactionEmoji;
}

interface MessageRow {
  id: number;
  user_id: string;
  display_name: string;
  body: string;
  created_at: Date;
}

interface ReactionRow {
  message_id: number;
  user_id: string;
  emoji: ReactionEmoji;
}

const MESSAGE_COLUMNS = "id, user_id, display_name, body, created_at";

const failed = (error: unknown): never => {
  if (error instanceof ApiError) throw error;
  logError("db wall.repo", error);
  throw new ApiError(API_ERROR_CODES.upstream_failed, 502);
};

const toMessage = (row: MessageRow): WallMessageRecord => ({
  id: Number(row.id),
  userId: row.user_id,
  displayName: row.display_name,
  body: row.body,
  createdAt: row.created_at.toISOString(),
});

/** The newest `WALL_LIMIT` messages, oldest first. */
export async function listWallMessages(roomId: string): Promise<WallMessageRecord[]> {
  const rows = await (await sql())
    .rows<MessageRow>(
      `SELECT ${MESSAGE_COLUMNS} FROM wall_messages WHERE room_id = ?
       ORDER BY created_at DESC, id DESC LIMIT ?`,
      [roomId, WALL_LIMIT],
    )
    .catch(failed);
  return rows.reverse().map(toMessage);
}

/** How many goodbyes the room holds — all of them, not only the ones the wall shows. */
export async function countWallMessages(roomId: string): Promise<number> {
  const [row] = await (await sql())
    .rows<{ count: number }>("SELECT COUNT(*) AS count FROM wall_messages WHERE room_id = ?", [
      roomId,
    ])
    .catch(failed);
  return Number(row?.count ?? 0);
}

/** One of the room's goodbyes, or null once it is gone. */
export async function findWallMessage(
  roomId: string,
  messageId: number,
): Promise<WallMessageRecord | null> {
  const [row] = await (await sql())
    .rows<MessageRow>(`SELECT ${MESSAGE_COLUMNS} FROM wall_messages WHERE room_id = ? AND id = ?`, [
      roomId,
      messageId,
    ])
    .catch(failed);
  return row ? toMessage(row) : null;
}

export async function listWallReactions(roomId: string): Promise<WallReactionRecord[]> {
  const rows = await (await sql())
    .rows<ReactionRow>("SELECT message_id, user_id, emoji FROM wall_reactions WHERE room_id = ?", [
      roomId,
    ])
    .catch(failed);
  return rows.map((row) => ({
    messageId: Number(row.message_id),
    userId: row.user_id,
    emoji: row.emoji,
  }));
}

/**
 * Posts as the user, under their player name. `too_fast` (429) if they posted in the last
 * 3 seconds — or are not a player, which the handler has already ruled out.
 */
export async function insertWallMessage(
  roomId: string,
  userId: string,
  body: string,
): Promise<WallMessageRecord> {
  const db = await sql();
  const now = new Date();
  const { affectedRows, insertId } = await db
    .run(
      `INSERT INTO wall_messages (room_id, user_id, display_name, body, created_at)
       SELECT p.room_id, p.user_id, p.display_name, ?, ? FROM players p
       WHERE p.room_id = ? AND p.user_id = ?
         AND NOT EXISTS (
           SELECT 1 FROM wall_messages w
           WHERE w.room_id = p.room_id AND w.user_id = p.user_id AND w.created_at > ?
         )`,
      [body, now, roomId, userId, new Date(now.getTime() - POST_GAP_MS)],
    )
    .catch(failed);
  if (affectedRows === 0) throw new ApiError(API_ERROR_CODES.too_fast, 429);
  const message = await findWallMessage(roomId, insertId);
  if (!message) throw new ApiError(API_ERROR_CODES.upstream_failed, 502);
  return message;
}

/**
 * Reacts as the user, or changes their reaction — one per person per message. `forbidden` unless
 * the message is in the room and the user is one of its players.
 */
export async function saveReaction(reaction: WallReactionRecord & { roomId: string }): Promise<void> {
  const { affectedRows } = await (await sql())
    .run(
      `INSERT INTO wall_reactions (message_id, user_id, room_id, emoji)
       SELECT w.id, ?, w.room_id, ? FROM wall_messages w
       WHERE w.id = ? AND w.room_id = ?
         AND EXISTS (SELECT 1 FROM players p WHERE p.room_id = w.room_id AND p.user_id = ?)
       ON DUPLICATE KEY UPDATE emoji = ?`,
      [
        reaction.userId,
        reaction.emoji,
        reaction.messageId,
        reaction.roomId,
        reaction.userId,
        reaction.emoji,
      ],
    )
    .catch(failed);
  if (affectedRows === 0) throw new ApiError(API_ERROR_CODES.forbidden, 403);
}

/** Takes the user's reaction back. Nothing to take back is not an error. */
export async function removeReaction(messageId: number, userId: string) {
  await (await sql())
    .run("DELETE FROM wall_reactions WHERE message_id = ? AND user_id = ?", [messageId, userId])
    .catch(failed);
}

/** Removes a goodbye from the room's wall — the host's call. */
export async function deleteWallMessage(roomId: string, messageId: number): Promise<void> {
  await (await sql())
    .run("DELETE FROM wall_messages WHERE room_id = ? AND id = ?", [roomId, messageId])
    .catch(failed);
}
