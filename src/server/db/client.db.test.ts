import { afterAll, describe, expect, it, vi } from "vitest";

// The schema and the connection's promises: migrations applied once, times in UTC, emoji kept
// whole, and the checks the repos lean on. Against MYSQL_* (`npm run db:up` for a local one).
vi.mock("server-only", () => ({}));
// Imported inside the tests: the module reads the environment as it loads.
const client = () => import("./client");

describe.skipIf(!process.env.MYSQL_HOST)("the MySQL client", () => {
  afterAll(async () => (await client()).closeDatabase());

  it("has applied every migration, once", async () => {
    const { MIGRATIONS } = await import("./migrations");
    const db = await (await client()).sql();
    const applied = await db.rows<{ id: string }>(
      "SELECT id FROM schema_migrations ORDER BY id",
    );
    expect(applied.map((row) => row.id)).toEqual(
      MIGRATIONS.map((migration) => migration.id),
    );
  });

  it("reads and writes times as UTC", async () => {
    const db = await (await client()).sql();
    const [row] = await db.rows<{ zone: string; now: Date }>(
      "SELECT @@session.time_zone AS zone, NOW(3) AS now",
    );
    expect(row.zone).toBe("+00:00");
    expect(Math.abs(row.now.getTime() - Date.now())).toBeLessThan(5_000);
  });

  it("refuses what the checks refuse, and keeps an emoji whole", async () => {
    const { isCheckFailure, isDuplicateKey, sql } = await client();
    const db = await sql();
    const user = crypto.randomUUID();
    const other = crypto.randomUUID();
    const room = crypto.randomUUID();
    await db.run("INSERT INTO users (id) VALUES (?)", [user]);
    try {
      await expect(
        db.run(
          `INSERT INTO rooms (id, slug, host_name, group_name, window_start, window_end,
             day_start_hour, day_end_hour, voting_closes_at)
           VALUES (?, 'no', 'Dana', 'Group — delete me', '2026-12-01', '2026-12-02', 9, 21, ?)`,
          [room, new Date()],
        ),
      ).rejects.toSatisfy(isCheckFailure);

      const slug = `t${room.slice(0, 7)}`;
      await db.run(
        `INSERT INTO rooms (id, slug, host_name, group_name, window_start, window_end,
           day_start_hour, day_end_hour, voting_closes_at)
         VALUES (?, ?, 'דנה', 'Group — delete me', '2026-12-01', '2026-12-02', 9, 21, ?)`,
        [room, slug, new Date("2026-12-01T07:00:00.250Z")],
      );
      await expect(
        db.run(
          `INSERT INTO rooms (id, slug, host_name, group_name, window_start, window_end,
             day_start_hour, day_end_hour, voting_closes_at)
           VALUES (?, ?, 'Dana', 'Group — delete me', '2026-12-01', '2026-12-02', 9, 21, ?)`,
          [crypto.randomUUID(), slug, new Date()],
        ),
      ).rejects.toSatisfy(isDuplicateKey);

      const [stored] = await db.rows<{
        host_name: string;
        window_start: string;
        voting_closes_at: Date;
      }>(
        "SELECT host_name, window_start, voting_closes_at FROM rooms WHERE id = ?",
        [room],
      );
      expect(stored.host_name).toBe("דנה");
      expect(stored.window_start).toBe("2026-12-01");
      expect(stored.voting_closes_at.toISOString()).toBe(
        "2026-12-01T07:00:00.250Z",
      );

      await expect(
        db.run(
          "INSERT INTO scores (room_id, user_id, game, score) VALUES (?, ?, 'trivia', 9999)",
          [room, user],
        ),
      ).rejects.toSatisfy(isCheckFailure);

      await db.run(
        "INSERT INTO players (room_id, user_id, display_name) VALUES (?, ?, 'Dana')",
        [room, user],
      );
      const { insertId } = await db.run(
        "INSERT INTO wall_messages (room_id, user_id, display_name, body) VALUES (?, ?, 'Dana', 'bye')",
        [room, user],
      );
      await db.run(
        "INSERT INTO wall_reactions (message_id, user_id, room_id, emoji) VALUES (?, ?, ?, '❤️')",
        [insertId, user, room],
      );
      // U+2764 alone, without the emoji selector: a different string, which the check refuses.
      await db.run("INSERT INTO users (id) VALUES (?)", [other]);
      await expect(
        db.run(
          "INSERT INTO wall_reactions (message_id, user_id, room_id, emoji) VALUES (?, ?, ?, '\u2764')",
          [insertId, other, room],
        ),
      ).rejects.toSatisfy(isCheckFailure);
      const [reaction] = await db.rows<{ emoji: string }>(
        "SELECT emoji FROM wall_reactions WHERE message_id = ?",
        [insertId],
      );
      expect(reaction.emoji).toBe("❤️");
    } finally {
      await db.run("DELETE FROM rooms WHERE id = ?", [room]);
      await db.run("DELETE FROM users WHERE id IN (?, ?)", [user, other]);
    }
  });
});
