import "server-only";
import { sql } from "./client";
import { MIGRATIONS } from "./migrations";

/**
 * The migrations the database has recorded, and those of this build it hasn't — none once the pool
 * is open, unless a row went missing since. `/api/health`'s query: answering it is the database
 * answering. A failure is thrown as it came; the caller times it and reports it.
 */
export async function migrationState(): Promise<{ applied: number; pending: string[] }> {
  const rows = await (await sql()).rows<{ id: string }>("SELECT id FROM schema_migrations");
  const applied = new Set(rows.map((row) => row.id));
  const pending = MIGRATIONS.map((migration) => migration.id).filter((id) => !applied.has(id));
  return { applied: applied.size, pending };
}
