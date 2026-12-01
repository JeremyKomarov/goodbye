// Runs once as a server starts (Next's `register`). On the Node server — the app's one process on
// Hostinger (docs/DECISIONS.md #19) — it names the commit it runs, so hPanel's log says which build
// each start was (plan 36.1); logs an error nothing caught under the app's prefix (plan 36.3); and
// starts the database's clean-up timer.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { BUILD_SHA } = await import("@/core/config/build");
  const { logError, logInfo } = await import("@/server/log");
  logInfo(`server started, commit ${BUILD_SHA}`);
  // Next keeps the process up through both, and logs them without the prefix. These only add the
  // prefixed line: a monitor for the exception, and one more listener for the rejection.
  process.on("uncaughtExceptionMonitor", (error) => logError("uncaughtException", error));
  process.on("unhandledRejection", (reason) => logError("unhandledRejection", reason));
  const { startCleanup } = await import("@/server/jobs/cleanup");
  startCleanup();
}
