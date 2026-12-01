import "server-only";
import { API_ERROR_CODES, ApiError } from "@/core/api/api-error";
import { BUILD_SHA } from "@/core/config/build";
import { migrationState } from "@/server/db/health.repo";
import { liveCounts } from "@/server/live/room-bus";
import { logError } from "@/server/log";

/** What `/api/health` answers while the app and its database are up. Every key one word. */
export interface HealthDto {
  status: "ok";
  /** The commit this build is of (`core/config/build.ts`). */
  commit: string;
  /** Seconds since this process started. */
  uptime: number;
  /** How long the database took to answer, and how many migrations it has. */
  database: { ms: number; migrations: number };
  /** This process's live streams, and the rooms they are on. */
  live: { rooms: number; streams: number };
}

/** How long the database has to answer before the app counts as down. */
export const DATABASE_DEADLINE_MS = 2_000;
/** One check's answer serves every request this long after it, so a flood of checks is one query. */
export const CHECK_REUSED_MS = 5_000;

type DatabaseHealth = HealthDto["database"];
let last: { at: number; check: Promise<DatabaseHealth> } | undefined;

/** The database within the deadline, with every migration applied; `unavailable` otherwise, logged once. */
async function checkDatabase(): Promise<DatabaseHealth> {
  const started = performance.now();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`no answer in ${DATABASE_DEADLINE_MS}ms`)),
      DATABASE_DEADLINE_MS,
    );
  });
  const query = migrationState();
  // Past the deadline the query may still fail; that is this check's, already reported.
  query.catch(() => undefined);
  try {
    const { applied, pending } = await Promise.race([query, deadline]);
    if (pending.length) throw new Error(`migrations not applied: ${pending.join(", ")}`);
    return { ms: Math.round(performance.now() - started), migrations: applied };
  } catch (error) {
    logError("health database", error);
    throw new ApiError(API_ERROR_CODES.unavailable, 503);
  } finally {
    clearTimeout(timer);
  }
}

/** This process's health: `unavailable` (503) when the database doesn't answer in time. */
export async function healthReport(now = Date.now()): Promise<HealthDto> {
  if (!last || now - last.at >= CHECK_REUSED_MS) last = { at: now, check: checkDatabase() };
  const database = await last.check;
  return {
    status: "ok",
    commit: BUILD_SHA,
    uptime: Math.round(process.uptime()),
    database,
    live: liveCounts(),
  };
}
