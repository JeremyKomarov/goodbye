// Runs once as a server starts (Next's `register`). On the Node server — the app's one process on
// Hostinger (docs/DECISIONS.md #19) — it starts the database's clean-up timer.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { startCleanup } = await import("@/server/jobs/cleanup");
  startCleanup();
}
