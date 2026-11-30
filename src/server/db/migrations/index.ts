import "server-only";
import { INIT } from "./0001-init";

// Applied in order, each once, by `client.ts` before its first query; `schema_migrations` records
// which have run. A schema change is a new entry at the end — never an edit to one already applied.

export interface Migration {
  id: string;
  sql: string;
}

export const MIGRATIONS: readonly Migration[] = [{ id: "0001-init", sql: INIT }];
