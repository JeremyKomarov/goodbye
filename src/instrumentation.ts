// Runs once as a server starts (Next's `register`). On the Node server — the app's one process on
// Hostinger (docs/DECISIONS.md #19) — it names the commit it runs, so hPanel's log says which build
// each start was (plan 36.1), and starts the database's clean-up timer.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { BUILD_SHA } = await import("@/core/config/build");
  console.log(`[goodbye] server started, commit ${BUILD_SHA}`);
  const { startCleanup } = await import("@/server/jobs/cleanup");
  startCleanup();
}
