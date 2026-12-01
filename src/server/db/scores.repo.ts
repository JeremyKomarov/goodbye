import "server-only";
import { API_ERROR_CODES, ApiError } from "@/core/api/api-error";
import type { GameId } from "@/core/constants/games.const";
import { ROOM_STATUSES } from "@/core/constants/room.const";
import { sql } from "./client";
import { logError } from "@/server/log";

// The games' scores: `scores`, one row per finished game. A player's best per game is read here,
// under their player name.

export interface BestScoreRecord {
  game: GameId;
  userId: string;
  displayName: string;
  score: number;
}

interface BestScoreRow {
  game: GameId;
  user_id: string;
  display_name: string;
  score: number;
}

const failed = (error: unknown): never => {
  if (error instanceof ApiError) throw error;
  logError("db scores.repo", error);
  throw new ApiError(API_ERROR_CODES.upstream_failed, 502);
};

/**
 * Every player's best score in every game of the room, unordered — the caller ranks them. Runaway
 * is a time, so its best is the lowest; a tie goes to the earlier score.
 */
export async function listBestScores(roomId: string): Promise<BestScoreRecord[]> {
  const rows = await (await sql())
    .rows<BestScoreRow>(
      `SELECT game, user_id, display_name, score FROM (
         SELECT s.game, s.user_id, p.display_name, s.score,
           ROW_NUMBER() OVER (
             PARTITION BY s.game, s.user_id
             ORDER BY CASE WHEN s.game = 'runaway' THEN s.score ELSE -s.score END, s.created_at, s.id
           ) AS place
         FROM scores s
         JOIN players p ON p.room_id = s.room_id AND p.user_id = s.user_id
         WHERE s.room_id = ?
       ) ranked
       WHERE place = 1`,
      [roomId],
    )
    .catch(failed);
  return rows.map((row) => ({
    game: row.game,
    userId: row.user_id,
    displayName: row.display_name,
    score: row.score,
  }));
}

/** Keeps a finished game's score — `games_closed` once the host has left. */
export async function insertScore(
  roomId: string,
  userId: string,
  game: GameId,
  score: number,
): Promise<void> {
  const { affectedRows } = await (await sql())
    .run(
      `INSERT INTO scores (room_id, user_id, game, score)
       SELECT r.id, ?, ?, ? FROM rooms r WHERE r.id = ? AND r.status <> ?`,
      [userId, game, score, roomId, ROOM_STATUSES.exited],
    )
    .catch(failed);
  if (affectedRows === 0) throw new ApiError(API_ERROR_CODES.games_closed, 409);
}
