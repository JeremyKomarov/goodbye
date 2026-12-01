import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const migrationState = vi.fn<() => Promise<{ applied: number; pending: string[] }>>();
vi.mock("@/server/db/health.repo", () => ({ migrationState }));
const { CHECK_REUSED_MS, DATABASE_DEADLINE_MS, healthReport } = await import("./health.server");

// Each test starts its clock past the last one's reuse window, so it runs a check of its own.
let clock = 0;
const fresh = () => (clock += CHECK_REUSED_MS * 10);

afterEach(() => {
  vi.useRealTimers();
  migrationState.mockReset();
});

describe("healthReport", () => {
  it("answers the commit, the uptime, the database's migrations and the live counts", async () => {
    migrationState.mockResolvedValue({ applied: 1, pending: [] });
    const report = await healthReport(fresh());
    expect(report).toMatchObject({
      status: "ok",
      commit: expect.any(String),
      database: { migrations: 1 },
      live: { rooms: expect.any(Number), streams: expect.any(Number) },
    });
    expect(report.uptime).toBeGreaterThanOrEqual(0);
  });

  it("is unavailable when the database fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    migrationState.mockRejectedValue(new Error("connect ECONNREFUSED"));
    await expect(healthReport(fresh())).rejects.toMatchObject({ code: "unavailable", status: 503 });
  });

  it("is unavailable when the database doesn't answer within the deadline", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.useFakeTimers();
    migrationState.mockReturnValue(new Promise(() => {}));
    const report = healthReport(fresh());
    const settled = expect(report).rejects.toMatchObject({ code: "unavailable" });
    await vi.advanceTimersByTimeAsync(DATABASE_DEADLINE_MS);
    await settled;
  });

  it("is unavailable while a migration of this build isn't in the database", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    migrationState.mockResolvedValue({ applied: 1, pending: ["0002-next"] });
    await expect(healthReport(fresh())).rejects.toMatchObject({ code: "unavailable" });
  });

  it("asks the database once for every check inside the reuse window", async () => {
    migrationState.mockResolvedValue({ applied: 1, pending: [] });
    const at = fresh();
    await Promise.all([healthReport(at), healthReport(at + 1), healthReport(at + CHECK_REUSED_MS - 1)]);
    expect(migrationState).toHaveBeenCalledTimes(1);
    await healthReport(at + CHECK_REUSED_MS);
    expect(migrationState).toHaveBeenCalledTimes(2);
  });
});
