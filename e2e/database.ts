// The database the app under test writes to, reached as the `*.db.test.ts` files reach it: the
// MYSQL_* values in .env.local. For the specs that write, `rooms.ts`, and the sweep before a run.
// In UTC, as the app's own pool is (src/server/db/client.ts).
import { createPool, type Pool, type RowDataPacket } from "mysql2/promise";

/** Whether there is a database to write to: not without MYSQL_HOST, and never in CI. */
export const hasDatabase = () => Boolean(process.env.MYSQL_HOST) && !process.env.E2E_NO_DATABASE;

let pool: Pool | undefined;

function open(): Pool {
  if (pool) return pool;
  pool = createPool({
    host: process.env.MYSQL_HOST,
    port: Number(process.env.MYSQL_PORT || 3306),
    database: process.env.MYSQL_DATABASE,
    user: process.env.MYSQL_USER,
    password: process.env.MYSQL_PASSWORD,
    charset: "utf8mb4_unicode_ci",
    timezone: "Z",
    dateStrings: ["DATE"],
    connectionLimit: 4,
  });
  pool.on("connection", (connection) => void connection.query("SET time_zone = '+00:00'"));
  return pool;
}

type Param = string | number | Date | null | readonly string[];

/** The rows a statement reads. */
export async function rows<T>(statement: string, params: Param[] = []): Promise<T[]> {
  const [result] = await open().query<RowDataPacket[]>(statement, params);
  return result as T[];
}

/** Runs a statement that writes. */
export async function run(statement: string, params: Param[] = []): Promise<void> {
  await open().query(statement, params);
}

/** Lets the process end: the sweep's, once it is done. */
export async function closeDatabase(): Promise<void> {
  await pool?.end();
  pool = undefined;
}
