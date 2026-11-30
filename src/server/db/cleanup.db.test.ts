import { afterAll, describe, expect, it, vi } from "vitest";

// Against MYSQL_* (`npm run test:db`): what the clean-up deletes, and what it keeps — rooms by
// their exit and their age, users in no room, sessions past their cookie, old rate-limit windows.
// Rows are written with their times set back; whatever the clean-up leaves is deleted afterwards.
vi.mock("server-only", () => ({}));
const DAY_MS = 86_400_000;
const rooms: string[] = [];
const users: string[] = [];

const db = async () => (await import("./client")).sql();
const daysAgo = (days: number) => new Date(Date.now() - days * DAY_MS);

async function room(made: number, exited?: number) {
  const id = crypto.randomUUID();
  rooms.push(id);
  const day = daysAgo(made).toISOString().slice(0, 10);
  await (
    await db()
  ).run(
    `INSERT INTO rooms (id, slug, host_name, group_name, window_start, window_end, day_start_hour,
       day_end_hour, voting_closes_at, status, exited_at, created_at)
     VALUES (?, ?, 'test:db', 'test:db — delete me', ?, ?, 9, 22, ?, ?, ?, ?)`,
    [
      id,
      `cl${crypto.randomUUID().slice(0, 8)}`,
      day,
      day,
      daysAgo(made),
      exited === undefined ? "voting" : "exited",
      exited === undefined ? null : daysAgo(exited),
      daysAgo(made),
    ],
  );
  return id;
}

async function user(made: number, inRoom?: string) {
  const id = crypto.randomUUID();
  users.push(id);
  await (
    await db()
  ).run("INSERT INTO users (id, created_at) VALUES (?, ?)", [
    id,
    daysAgo(made),
  ]);
  if (inRoom)
    await (
      await db()
    ).run(
      "INSERT INTO players (room_id, user_id, display_name) VALUES (?, ?, ?)",
      [inRoom, id, `P${id.slice(0, 6)}`],
    );
  return id;
}

const exists = async (table: string, column: string, value: string) =>
  (
    await (
      await db()
    ).rows(`SELECT 1 FROM ${table} WHERE ${column} = ?`, [value])
  ).length > 0;

describe.skipIf(!process.env.MYSQL_HOST)("the clean-up against MySQL", () => {
  afterAll(async () => {
    const { closeDatabase } = await import("./client");
    const run = await db();
    if (rooms.length)
      await run.run("DELETE FROM rooms WHERE id IN (?)", [rooms]);
    if (users.length)
      await run.run("DELETE FROM users WHERE id IN (?)", [users]);
    await closeDatabase();
  });

  it("deletes what is past its time, and keeps what is not", async () => {
    const exitedLongAgo = await room(40, 31);
    const exitedLately = await room(40, 29);
    const neverExited = await room(61);
    const young = await room(59);

    const leftInOldRoom = await user(45, exitedLongAgo);
    const stillPlaying = await user(45, young);
    const inNoRoom = await user(31);
    const newcomer = await user(29);

    const run = await db();
    const oldSession = "a".repeat(64);
    const freshSession = "b".repeat(64);
    await run.run(
      "INSERT INTO sessions (token_hash, user_id, created_at) VALUES (?, ?, ?)",
      [oldSession, stillPlaying, daysAgo(401)],
    );
    await run.run(
      "INSERT INTO sessions (token_hash, user_id, created_at) VALUES (?, ?, ?)",
      [freshSession, stillPlaying, daysAgo(399)],
    );
    const oldWindow = `cleanup-test:${crypto.randomUUID()}`;
    const freshWindow = `cleanup-test:${crypto.randomUUID()}`;
    await run.run(
      "INSERT INTO rate_limits (rate_key, window_start, hits) VALUES (?, ?, 1), (?, ?, 1)",
      [oldWindow, daysAgo(2), freshWindow, new Date()],
    );

    const { deleteExpired } = await import("./cleanup.repo");
    const counts = await deleteExpired();
    expect(counts.rooms).toBeGreaterThanOrEqual(2);

    expect(await exists("rooms", "id", exitedLongAgo)).toBe(false);
    expect(await exists("rooms", "id", neverExited)).toBe(false);
    expect(await exists("rooms", "id", exitedLately)).toBe(true);
    expect(await exists("rooms", "id", young)).toBe(true);

    expect(await exists("users", "id", leftInOldRoom)).toBe(false);
    expect(await exists("users", "id", inNoRoom)).toBe(false);
    expect(await exists("users", "id", stillPlaying)).toBe(true);
    expect(await exists("users", "id", newcomer)).toBe(true);

    expect(await exists("sessions", "token_hash", oldSession)).toBe(false);
    expect(await exists("sessions", "token_hash", freshSession)).toBe(true);
    expect(await exists("rate_limits", "rate_key", oldWindow)).toBe(false);
    expect(await exists("rate_limits", "rate_key", freshWindow)).toBe(true);

    expect(await deleteExpired()).toMatchObject({ rooms: 0, sessions: 0 });
  });
});
