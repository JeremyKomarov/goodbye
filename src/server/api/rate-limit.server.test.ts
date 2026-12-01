import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const hitRateLimit = vi.fn<(key: string, windowSeconds: number, max: number) => Promise<boolean>>();
vi.mock("@/server/db/rate-limits.repo", () => ({ hitRateLimit }));
const { addressKey, callerIp, requireWithinLimit } = await import("./rate-limit.server");

const budget = { name: "wall", windowSeconds: 60, max: 5 };
const request = (headers: Record<string, string>) => new Request("http://test", { headers });

describe("callerIp", () => {
  it("reads x-real-ip, which the CDN sets, over anything the client put in x-forwarded-for", () => {
    const sent = { "x-forwarded-for": "made-up, 1.2.3.4", "x-real-ip": "1.2.3.4" };
    expect(callerIp(request(sent))).toBe("1.2.3.4");
  });

  it("falls back to the entry appended last, never one the client wrote before it", () => {
    expect(callerIp(request({ "x-forwarded-for": "made-up, 1.2.3.4" }))).toBe("1.2.3.4");
    expect(callerIp(request({ "x-forwarded-for": "5.6.7.8" }))).toBe("5.6.7.8");
  });

  it("falls back to one shared key", () => {
    expect(callerIp(request({}))).toBe("unknown");
  });

  it("counts an IPv6 caller by its /64", () => {
    expect(callerIp(request({ "x-real-ip": "2a02:4780:1:2:aaaa:bbbb:cccc:dddd" }))).toBe("2a02:4780:1:2::/64");
  });
});

describe("addressKey", () => {
  it("keeps an IPv4 address, and a made-up one, as it is", () => {
    expect(addressKey("1.2.3.4")).toBe("1.2.3.4");
    expect(addressKey("e2e-0b9c")).toBe("e2e-0b9c");
  });

  it("gives every address in one /64 the same key, and another /64 its own", () => {
    const keys = [
      "2001:db8:0:1:0:0:0:1",
      "2001:0db8:0000:0001:ffff:ffff:ffff:fffe",
      "2001:DB8:0:1::42",
      "2001:db8::1:0:0:0:9",
      "2001:db8:0:1::1%eth0",
    ].map(addressKey);
    expect(new Set(keys)).toEqual(new Set(["2001:db8:0:1::/64"]));
    expect(addressKey("2001:db8:0:2::1")).toBe("2001:db8:0:2::/64");
    expect(addressKey("2001:db8::1")).toBe("2001:db8:0:0::/64");
    expect(addressKey("::1")).toBe("0:0:0:0::/64");
  });

  it("reads an IPv4 address written as IPv6 as the IPv4 one", () => {
    expect(addressKey("::ffff:1.2.3.4")).toBe("1.2.3.4");
  });
});

describe("requireWithinLimit", () => {
  it("counts under the budget's name and the caller, and passes within budget", async () => {
    hitRateLimit.mockResolvedValueOnce(true);
    await expect(requireWithinLimit(budget, "u1")).resolves.toBeUndefined();
    expect(hitRateLimit).toHaveBeenLastCalledWith("wall:u1", 60, 5);
  });

  it("throws rate_limited once the budget is spent", async () => {
    hitRateLimit.mockResolvedValueOnce(false);
    await expect(requireWithinLimit(budget, "u1")).rejects.toMatchObject({
      code: "rate_limited",
      status: 429,
    });
  });

  it("lets a failed count fail the request, not pass it", async () => {
    hitRateLimit.mockRejectedValueOnce(Object.assign(new Error(), { code: "upstream_failed" }));
    await expect(requireWithinLimit(budget, "u1")).rejects.toMatchObject({ code: "upstream_failed" });
  });
});
