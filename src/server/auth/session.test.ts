import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/server/db/users.repo", async () => {
  const { hashToken } = await import("./admin-token");
  const good = hashToken("good");
  return {
    userIdForSession: async (hash: string) => (hash === good ? "u1" : null),
    createSession: async () => undefined,
  };
});
const { isSameOrigin, requireCaller, sessionToken } = await import("./session");

const request = (headers: Record<string, string> = {}, method = "POST") =>
  new Request("http://site.test/api", { method, headers });

describe("sessionToken", () => {
  it("reads the session cookie among others", () => {
    expect(sessionToken(request({ cookie: "a=1; goodbye_session=abc; b=2" }))).toBe("abc");
  });

  it("is null without one, or empty", () => {
    expect(sessionToken(request())).toBeNull();
    expect(sessionToken(request({ cookie: "goodbye_sessionx=abc; goodbye_session=" }))).toBeNull();
  });
});

describe("isSameOrigin", () => {
  it("passes a read, a write with no Origin, and a write from the host it was sent to", () => {
    expect(isSameOrigin(request({ origin: "https://evil.test" }, "GET"))).toBe(true);
    expect(isSameOrigin(request())).toBe(true);
    expect(isSameOrigin(request({ origin: "http://site.test", host: "site.test" }))).toBe(true);
    expect(
      isSameOrigin(
        request({ origin: "https://goodbye.app", host: "10.0.0.1:3000", "x-forwarded-host": "goodbye.app" }),
      ),
    ).toBe(true);
  });

  it("refuses a write from another site, or a malformed Origin", () => {
    expect(isSameOrigin(request({ origin: "https://evil.test", host: "site.test" }))).toBe(false);
    expect(isSameOrigin(request({ origin: "null", host: "site.test" }))).toBe(false);
  });
});

describe("requireCaller", () => {
  it("answers the caller for a session the app made", async () => {
    await expect(requireCaller(request({ cookie: "goodbye_session=good" }))).resolves.toMatchObject({
      userId: "u1",
    });
  });

  it("throws unauthorized without a session, or with an unknown one", async () => {
    for (const cookie of ["", "goodbye_session=bad"])
      await expect(requireCaller(request({ cookie }))).rejects.toMatchObject({ code: "unauthorized" });
  });

  it("throws forbidden for a write from another site, session or not", async () => {
    await expect(
      requireCaller(request({ cookie: "goodbye_session=good", origin: "https://evil.test", host: "site.test" })),
    ).rejects.toMatchObject({ code: "forbidden" });
  });
});
