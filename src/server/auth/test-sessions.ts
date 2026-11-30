import "server-only";
import { createUser, deleteUsers } from "@/server/db/users.repo";
import { SESSION_COOKIE, startSession } from "./session";

// Sessions for the `*.db.test.ts` files: a user and a signed-in session, made the way
// `POST /api/me/session` makes them, without spending the per-IP budget. A test deletes its users
// afterwards, and with them everything they did.

export interface TestSession {
  userId: string;
  /** The `cookie` header a request from this player's browser carries. */
  cookie: string;
}

/** A new user and a session for them, as a player's browser would hold it. */
export async function testSession(): Promise<TestSession> {
  const userId = await createUser();
  return { userId, cookie: `${SESSION_COOKIE}=${await startSession(userId)}` };
}

/** Deletes the test's users, their sessions, and every row they made. */
export async function deleteTestUsers(userIds: string[]): Promise<void> {
  await deleteUsers(userIds);
}
