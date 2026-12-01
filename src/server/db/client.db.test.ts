import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import type { Sql } from "./client";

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

// Plan 42: deadlocks made on purpose, on `rate_limits` rows of this test's own, deleted after.
describe.skipIf(!process.env.MYSQL_HOST)("a deadlock's victim", () => {
  const window = new Date("2026-12-01T00:00:00Z");
  let prefix = "";
  let log: ReturnType<typeof vi.spyOn>;

  const bump = (db: Sql, key: string) =>
    db.run(
      "UPDATE rate_limits SET hits = hits + 1 WHERE rate_key = ? AND window_start = ?",
      [key, window],
    );
  const hitsOf = async (key: string) => {
    const [row] = await (await (await client()).sql()).rows<{ hits: number }>(
      "SELECT hits FROM rate_limits WHERE rate_key = ?",
      [key],
    );
    return row?.hits;
  };
  const insertRows = async (keys: string[]) =>
    (await (await client()).sql()).run(
      `INSERT INTO rate_limits (rate_key, window_start, hits) VALUES ${keys.map(() => "(?, ?, 0)").join(", ")}`,
      keys.flatMap((key) => [key, window]),
    );
  const retried = (what: unknown) =>
    expect(log).toHaveBeenCalledWith("[goodbye]", "db deadlock, retry", 1, what);

  beforeEach(() => {
    prefix = `test-deadlock-${crypto.randomUUID()}`;
    log = vi.spyOn(console, "log").mockImplementation(() => undefined);
  });
  afterEach(async () => {
    log.mockRestore();
    await (await (await client()).sql()).run("DELETE FROM rate_limits WHERE rate_key LIKE ?", [
      `${prefix}%`,
    ]);
  });
  afterAll(async () => (await client()).closeDatabase());

  it("runs a transaction again from its start, and both crossing transactions commit", async () => {
    const { transaction } = await client();
    const [a, b] = [`${prefix}-a`, `${prefix}-b`];
    await insertRows([a, b]);

    // Each holds one row, then asks for the other's: one of the two is the victim.
    let holding = 0;
    let bothHold!: () => void;
    const bothHolding = new Promise<void>((resolve) => (bothHold = resolve));
    let runs = 0;
    const crossing = (first: string, second: string) => {
      let run = 0;
      return transaction(async (tx) => {
        run++;
        runs++;
        await bump(tx, first);
        if (run === 1) {
          if (++holding === 2) bothHold();
          await bothHolding;
        }
        await bump(tx, second);
      });
    };
    await Promise.all([crossing(a, b), crossing(b, a)]);

    expect(runs).toBe(3);
    // The victim's first run left nothing: each row is bumped once by each transaction.
    expect(await hitsOf(a)).toBe(2);
    expect(await hitsOf(b)).toBe(2);
    retried("transaction");
  });

  it("runs a statement on the pool again when it is the victim", async () => {
    const { sql, transaction } = await client();
    const [one, two] = [`${prefix}-1`, `${prefix}-2`];
    // Rows the transaction changes first, so it outweighs the statement: InnoDB rolls back the
    // lighter of the two.
    const ballast = Array.from({ length: 20 }, (_, i) => `${prefix}-p${String(i).padStart(2, "0")}`);
    await insertRows([one, two, ...ballast]);

    let holdsTwo!: () => void;
    const holdingTwo = new Promise<void>((resolve) => (holdsTwo = resolve));
    let statementWaits!: () => void;
    const statementWaiting = new Promise<void>((resolve) => (statementWaits = resolve));
    const heavy = transaction(async (tx) => {
      await tx.run("UPDATE rate_limits SET hits = hits + 1 WHERE rate_key LIKE ?", [`${prefix}-p%`]);
      await bump(tx, two);
      holdsTwo();
      await statementWaiting;
      await bump(tx, one);
    });
    await holdingTwo;
    // Takes `one`, then waits on `two`, which the transaction holds while it asks for `one`.
    const statement = (await sql()).run(
      "UPDATE rate_limits SET hits = hits + 1 WHERE rate_key IN (?, ?)",
      [one, two],
    );
    await new Promise((resolve) => setTimeout(resolve, 400));
    statementWaits();
    await Promise.all([heavy, statement]);

    expect(await hitsOf(one)).toBe(2);
    expect(await hitsOf(two)).toBe(2);
    expect(await hitsOf(ballast[0])).toBe(1);
    retried(expect.stringMatching(/^UPDATE rate_limits SET hits = hits \+ 1/));
  });

  it("throws a deadlock that keeps happening once it has run twice more, and anything else at once", async () => {
    const { DEADLOCK_RETRIES, transaction } = await client();
    const deadlock = Object.assign(
      new Error("Deadlock found when trying to get lock; try restarting transaction"),
      { errno: 1213 },
    );
    let runs = 0;
    await expect(
      transaction(async () => {
        runs++;
        throw deadlock;
      }),
    ).rejects.toBe(deadlock);
    expect(runs).toBe(1 + DEADLOCK_RETRIES);

    runs = 0;
    await expect(
      transaction(async () => {
        runs++;
        throw Object.assign(new Error("Duplicate entry"), { errno: 1062 });
      }),
    ).rejects.toThrow("Duplicate entry");
    expect(runs).toBe(1);
  });
});
