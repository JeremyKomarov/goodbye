import { afterAll, describe, expect, it, vi } from "vitest";

// Against MYSQL_* (`npm run test:db`): a session the app starts names its user until it is
// ended, and deleting the user ends every session they had.
vi.mock("server-only", () => ({}));
const users: string[] = [];

describe.skipIf(!process.env.MYSQL_HOST)("users and sessions against MySQL", () => {
  afterAll(async () => {
    const { deleteUsers } = await import("./users.repo");
    const { closeDatabase } = await import("./client");
    await deleteUsers(users);
    await closeDatabase();
  });

  it("names the user of a session, and nobody once it has ended", async () => {
    const { createSession, createUser, deleteSession, userIdForSession } = await import("./users.repo");
    const userId = await createUser();
    users.push(userId);
    await createSession(userId, "1".repeat(64));
    await createSession(userId, "2".repeat(64));
    expect(await userIdForSession("1".repeat(64))).toBe(userId);
    expect(await userIdForSession("f".repeat(64))).toBeNull();

    await deleteSession("1".repeat(64));
    expect(await userIdForSession("1".repeat(64))).toBeNull();
    expect(await userIdForSession("2".repeat(64))).toBe(userId);
  });

  it("ends a deleted user's sessions with them", async () => {
    const { createSession, createUser, deleteUsers, userIdForSession } = await import("./users.repo");
    const userId = await createUser();
    await createSession(userId, "3".repeat(64));
    await deleteUsers([userId]);
    expect(await userIdForSession("3".repeat(64))).toBeNull();
  });
});
