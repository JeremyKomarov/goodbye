import "server-only";
import { API_ERROR_CODES, ApiError } from "@/core/api/api-error";
import { sql } from "./client";
import { logError } from "@/server/log";

// Each player's login code, kept so the host can send it to a player who lost it: `login_codes`,
// read and written by the server alone.

const failed = (error: unknown): never => {
  logError("db login-codes.repo", error);
  throw new ApiError(API_ERROR_CODES.upstream_failed, 502);
};

export async function findLoginCode(userId: string): Promise<string | null> {
  const [row] = await (await sql())
    .rows<{ code: string }>("SELECT code FROM login_codes WHERE user_id = ?", [userId])
    .catch(failed);
  return row?.code ?? null;
}

export async function saveLoginCode(userId: string, code: string): Promise<void> {
  const now = new Date();
  await (await sql())
    .run(
      `INSERT INTO login_codes (user_id, code, updated_at) VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE code = ?, updated_at = ?`,
      [userId, code, now, code, now],
    )
    .catch(failed);
}

/** The codes of these users, by user id; a user who has none is left out. */
export async function findLoginCodes(userIds: string[]): Promise<Map<string, string>> {
  if (userIds.length === 0) return new Map();
  const rows = await (await sql())
    .rows<{ user_id: string; code: string }>(
      "SELECT user_id, code FROM login_codes WHERE user_id IN (?)",
      [userIds],
    )
    .catch(failed);
  return new Map(rows.map((row) => [row.user_id, row.code]));
}
