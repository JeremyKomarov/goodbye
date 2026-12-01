import "server-only";
import { deleteExpired } from "@/server/db/cleanup.repo";
import { logError, logInfo } from "@/server/log";

// The database's clean-up (server/db/cleanup.repo.ts), on a timer in the app's one process: a
// minute after the server starts, then every six hours. Started once, by `src/instrumentation.ts`.
// A failed run is logged and tried again at the next one.

const FIRST_RUN_MS = 60_000;
const EVERY_MS = 6 * 3_600_000;
const KEY = Symbol.for("goodbye.cleanup");

/** Runs the clean-up once, and logs what went. */
export async function runCleanup(now = new Date()): Promise<void> {
  try {
    const counts = await deleteExpired(now);
    if (Object.values(counts).some(Boolean)) logInfo("cleanup", counts);
  } catch (error) {
    logError("cleanup failed", error);
  }
}

/** Starts the timer, once per process however often it is called. It never holds the process up. */
export function startCleanup(): void {
  const scope = globalThis as typeof globalThis & { [KEY]?: true };
  if (scope[KEY]) return;
  scope[KEY] = true;
  setTimeout(() => {
    void runCleanup();
    setInterval(() => void runCleanup(), EVERY_MS).unref();
  }, FIRST_RUN_MS).unref();
}
