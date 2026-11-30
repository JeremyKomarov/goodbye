import "server-only";
import { API_ERROR_CODES, ApiError } from "@/core/api/api-error";
import { db, sql } from "./client";

// Who is who: `users`, one row per browser that ever joined a room, and `sessions`, the browsers
// signed in as each — only the SHA-256 of a session's cookie is kept (server/auth/session.ts).

const failed = (error: unknown): never => {
  console.error("users.repo:", error);
  throw new ApiError(API_ERROR_CODES.upstream_failed, 502);
};

/** A new user, with nothing yet: no name, no room. */
export async function createUser(): Promise<string> {
  const id = crypto.randomUUID();
  await (await sql()).run("INSERT INTO users (id) VALUES (?)", [id]).catch(failed);
  return id;
}

/** Signs a browser in as `userId`: the session is known by its cookie's hash. */
export async function createSession(userId: string, tokenHash: string): Promise<void> {
  await (await sql())
    .run("INSERT INTO sessions (token_hash, user_id) VALUES (?, ?)", [tokenHash, userId])
    .catch(failed);
}

/** The user a session belongs to, or null for a session that was never made or has ended. */
export async function userIdForSession(tokenHash: string): Promise<string | null> {
  const [row] = await (await sql())
    .rows<{ user_id: string }>("SELECT user_id FROM sessions WHERE token_hash = ?", [tokenHash])
    .catch(failed);
  return row?.user_id ?? null;
}

/** Ends one browser's session. Ending one that is already gone is not an error. */
export async function deleteSession(tokenHash: string): Promise<void> {
  await (await sql()).run("DELETE FROM sessions WHERE token_hash = ?", [tokenHash]).catch(failed);
}

/** Deletes users, and by cascade their sessions and everything they did — the tests' clean-up. */
export async function deleteUsers(userIds: string[]): Promise<void> {
  if (userIds.length === 0) return;
  await (await sql()).run("DELETE FROM users WHERE id IN (?)", [userIds]).catch(failed);
}

/**
 * Puts an email and password login behind the user, so they can sign in as themselves elsewhere.
 * Setting the password signs out every session the user has. Supabase's, until 31.2.
 */
export async function setLoginPassword(userId: string, email: string, password: string) {
  const { error } = await db().auth.admin.updateUserById(userId, {
    email,
    password,
    email_confirm: true,
  });
  if (error) throw new ApiError(API_ERROR_CODES.upstream_failed, 502);
}
