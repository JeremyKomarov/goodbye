import { describe, expect, it, vi } from "vitest";

vi.mock("@/features/room/api/login-code.api", () => ({}));

const { keepCode } = await import("./useLoginCode");

const USER = "11111111-1111-1111-1111-111111111111";

describe("keepCode", () => {
  it("keeps the code it was given on the device, new or not", async () => {
    for (const created of [true, false]) {
      const steps = {
        fetchLoginCode: vi.fn(async () => ({ code: "ABCD2345", created })),
        saveLoginCode: vi.fn(),
      };
      await expect(keepCode(USER, created, steps)).resolves.toBe("ABCD2345");
      expect(steps.fetchLoginCode).toHaveBeenCalledWith({ fresh: created });
      expect(steps.saveLoginCode).toHaveBeenCalledWith(USER, "ABCD2345");
    }
  });

  it("keeps nothing when the code could not be had", async () => {
    const steps = {
      fetchLoginCode: vi.fn(async () => Promise.reject(new Error("offline"))),
      saveLoginCode: vi.fn(),
    };
    await expect(keepCode(USER, true, steps)).rejects.toThrow();
    expect(steps.saveLoginCode).not.toHaveBeenCalled();
  });
});
