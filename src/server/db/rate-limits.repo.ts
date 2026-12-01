import "server-only";
import { API_ERROR_CODES, ApiError } from "@/core/api/api-error";
import { sql } from "./client";
import { logError } from "@/server/log";

// The write routes' counts: `rate_limits`, one row per key per fixed window (docs/DECISIONS.md #15).

/**
 * Takes one hit on `key` in its window; true while the key is within `max` hits. Counted and read
 * in one statement — LAST_INSERT_ID(expr) hands back the count it wrote — so two requests at once
 * can't both slip under.
 */
export async function hitRateLimit(key: string, windowSeconds: number, max: number): Promise<boolean> {
  const windowMs = windowSeconds * 1000;
  const windowStart = new Date(Math.floor(Date.now() / windowMs) * windowMs);
  try {
    const { insertId } = await (await sql()).run(
      `INSERT INTO rate_limits (rate_key, window_start, hits) VALUES (?, ?, LAST_INSERT_ID(1))
       ON DUPLICATE KEY UPDATE hits = LAST_INSERT_ID(hits + 1)`,
      [key, windowStart],
    );
    return insertId <= max;
  } catch (error) {
    logError("db rate-limits.repo", error);
    throw new ApiError(API_ERROR_CODES.upstream_failed, 502);
  }
}
