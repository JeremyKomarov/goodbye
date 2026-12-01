import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const startCleanup = vi.fn();
vi.mock("@/server/jobs/cleanup", () => ({ startCleanup }));

describe("register", () => {
  const before = {
    exception: process.listeners("uncaughtExceptionMonitor"),
    rejection: process.listeners("unhandledRejection"),
  };
  afterEach(() => {
    for (const listener of process.listeners("uncaughtExceptionMonitor"))
      if (!before.exception.includes(listener)) process.off("uncaughtExceptionMonitor", listener);
    for (const listener of process.listeners("unhandledRejection"))
      if (!before.rejection.includes(listener)) process.off("unhandledRejection", listener);
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("names the commit, logs what nothing caught under the prefix, and starts the clean-up", async () => {
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const { register } = await import("./instrumentation");
    await register();
    expect(log).toHaveBeenCalledWith("[goodbye]", expect.stringMatching(/^server started, commit /));
    expect(startCleanup).toHaveBeenCalledTimes(1);

    // Node's types have no `emit` overload for the monitor event; it is a plain event all the same.
    const emit = process.emit.bind(process) as (event: string, ...args: unknown[]) => boolean;
    const thrown = new Error("thrown");
    emit("uncaughtExceptionMonitor", thrown, "uncaughtException");
    const rejected = new Error("rejected");
    process.emit("unhandledRejection", rejected, Promise.resolve());
    expect(error).toHaveBeenCalledWith("[goodbye]", "uncaughtException", thrown);
    expect(error).toHaveBeenCalledWith("[goodbye]", "unhandledRejection", rejected);
  });

  it("does nothing outside the Node runtime", async () => {
    vi.stubEnv("NEXT_RUNTIME", "edge");
    startCleanup.mockClear();
    const { register } = await import("./instrumentation");
    await register();
    expect(startCleanup).not.toHaveBeenCalled();
  });
});
