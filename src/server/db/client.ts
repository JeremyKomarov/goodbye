import "server-only";
import mysql, {
  type Connection,
  type Pool,
  type PoolConnection,
  type ResultSetHeader,
  type RowDataPacket,
} from "mysql2/promise";
import { serverEnv } from "@/core/config/env.server";
import { logInfo } from "@/server/log";
import { MIGRATIONS } from "./migrations";

// -- MySQL ------------------------------------------------------------------------------------
// One pool per server process, opened on the first query once every pending migration has run.
// Every time is UTC: the session's time zone is pinned, and mysql2 reads and writes Dates as UTC.

const connectionOptions = () => ({
  ...serverEnv.mysql,
  charset: "utf8mb4_unicode_ci",
  timezone: "Z",
  // A DATE is a calendar day in the room's time zone — a string, never shifted into a Date.
  dateStrings: ["DATE" as const],
});

const UTC = "SET time_zone = '+00:00'";
const MIGRATION_LOCK = "goodbye.migrate";

let pool: Promise<Pool> | undefined;

function mysqlPool(): Promise<Pool> {
  // A failed open (the database unreachable, a migration that failed) is tried again next time.
  pool ??= openPool().catch((error: unknown) => {
    pool = undefined;
    throw error;
  });
  return pool;
}

async function openPool(): Promise<Pool> {
  await migrate();
  const opened = mysql.createPool({
    ...connectionOptions(),
    connectionLimit: 10,
    enableKeepAlive: true,
  });
  // Queued ahead of anything the connection is given, so no query ever runs in the server's zone.
  opened.on("connection", (connection) => void connection.query(UTC));
  return opened;
}

/** Applies the migrations not yet in `schema_migrations`, in order, one server at a time. */
async function migrate() {
  const connection = await mysql.createConnection({
    ...connectionOptions(),
    multipleStatements: true,
  });
  try {
    await connection.query(UTC);
    const [[lock]] = await connection.query<RowDataPacket[]>(
      "SELECT GET_LOCK(?, 60) AS got",
      [MIGRATION_LOCK],
    );
    if (lock?.got !== 1)
      throw new Error("The database migration lock was not granted in 60s.");
    await connection.query(
      `CREATE TABLE IF NOT EXISTS schema_migrations (
        id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
        applied_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
    );
    const [rows] = await connection.query<RowDataPacket[]>(
      "SELECT id FROM schema_migrations",
    );
    const applied = new Set(rows.map((row) => row.id as string));
    for (const migration of MIGRATIONS) {
      if (applied.has(migration.id)) continue;
      await connection.query(migration.sql);
      await connection.query("INSERT INTO schema_migrations (id) VALUES (?)", [
        migration.id,
      ]);
    }
  } finally {
    await connection
      .query("DO RELEASE_LOCK(?)", [MIGRATION_LOCK])
      .catch(() => undefined);
    await connection.end();
  }
}

/** A placeholder's value: a list is an `IN (?)`'s. Times are `Date`s, never ISO strings. */
export type Param =
  string | number | boolean | Date | null | readonly (string | number)[];
type Params = readonly Param[];

/** What a statement runs on: the pool, or one connection inside a transaction. */
export interface Sql {
  /** The rows a SELECT answers, typed by the caller — the repo maps them straight away. */
  rows<T>(statement: string, params?: Params): Promise<T[]>;
  /** An INSERT, UPDATE or DELETE: `affectedRows`, `insertId`. */
  run(statement: string, params?: Params): Promise<ResultSetHeader>;
}

// -- Deadlocks --------------------------------------------------------------------------------
// InnoDB rolls a deadlock's victim back whole (errno 1213), so the victim can simply run again: a
// statement on the pool, which stands alone, or a transaction's `work` from its start. Never one
// statement inside a transaction — the statements before it are gone (plan 42).

/** How many times a deadlock's victim runs again before its error is thrown to the repo. */
export const DEADLOCK_RETRIES = 2;
/** The wait before each run again, drawn in this range so two victims don't collide once more. */
const DEADLOCK_WAIT_MS = { min: 10, max: 60 };

/** The statement's opening words, for the log line: placeholders only, never a value. */
const opening = (statement: string) =>
  statement.replace(/\s+/g, " ").trim().slice(0, 48);

async function againAfterDeadlock<T>(
  what: string,
  attempt: () => Promise<T>,
): Promise<T> {
  for (let retry = 1; ; retry++) {
    try {
      return await attempt();
    } catch (error) {
      if (!isDeadlock(error) || retry > DEADLOCK_RETRIES) throw error;
      logInfo("db deadlock, retry", retry, what);
      const { min, max } = DEADLOCK_WAIT_MS;
      await new Promise((resolve) =>
        setTimeout(resolve, min + Math.random() * (max - min)),
      );
    }
  }
}

/** `alone`: each statement is its own transaction (the pool), so a deadlock's victim runs again. */
const on = (
  target: Pool | PoolConnection | Connection,
  alone: boolean,
): Sql => {
  const retrying = <R>(statement: string, attempt: () => Promise<R>) =>
    alone ? againAfterDeadlock(opening(statement), attempt) : attempt();
  return {
    rows: <T>(statement: string, params: Params = []) =>
      retrying(statement, async () => {
        const [rows] = await target.query<RowDataPacket[]>(statement, [
          ...params,
        ]);
        return rows as T[];
      }),
    run: (statement, params = []) =>
      retrying(statement, async () => {
        const [result] = await target.query<ResultSetHeader>(statement, [
          ...params,
        ]);
        return result;
      }),
  };
};

/** The pool, for a statement that stands alone. A deadlock's victim runs again, twice at most. */
export async function sql(): Promise<Sql> {
  return on(await mysqlPool(), true);
}

/**
 * Runs `work` in one transaction on one connection: committed if it returns, rolled back if it
 * throws. Picked as a deadlock's victim, `work` runs again from its start, twice at most — so it
 * does nothing outside the database.
 */
export async function transaction<T>(
  work: (tx: Sql) => Promise<T>,
): Promise<T> {
  return againAfterDeadlock("transaction", () => inOneTransaction(work));
}

async function inOneTransaction<T>(work: (tx: Sql) => Promise<T>): Promise<T> {
  const connection = await (await mysqlPool()).getConnection();
  try {
    await connection.beginTransaction();
    const result = await work(on(connection, false));
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback().catch(() => undefined);
    throw error;
  } finally {
    connection.release();
  }
}

/** Closes the pool — for a test run, which otherwise keeps the process open on its sockets. */
export async function closeDatabase() {
  const open = pool;
  pool = undefined;
  if (open) await (await open).end();
}

// MySQL's error numbers, and MariaDB's where it numbers a thing differently.
const DUPLICATE_KEY = 1062;
const DEADLOCK = 1213;
const CHECK_FAILED = new Set([3819, 4025]);

const errno = (error: unknown) =>
  typeof error === "object" && error !== null && "errno" in error
    ? error.errno
    : undefined;

/** A unique key or primary key already holds the value. */
export const isDuplicateKey = (error: unknown) =>
  errno(error) === DUPLICATE_KEY;
/** InnoDB picked the statement's transaction as a deadlock's victim and rolled it back. */
export const isDeadlock = (error: unknown) => errno(error) === DEADLOCK;
/** A CHECK constraint refused the row. */
export const isCheckFailure = (error: unknown) =>
  CHECK_FAILED.has(errno(error) as number);
