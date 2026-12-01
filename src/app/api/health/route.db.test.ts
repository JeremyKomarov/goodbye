import { afterAll, describe, expect, it, vi } from "vitest";

// `/api/health` against MySQL (`npm run test:db`): up, uncached, and saying nothing of the
// database's address or account.
vi.mock("server-only", () => ({}));
// Outside a request, `connection()` throws; what it guards (prerendering) is the e2e's to check.
vi.mock("next/server", async (original) => ({
  ...(await original<typeof import("next/server")>()),
  connection: async () => {},
}));
const enabled = Boolean(process.env.MYSQL_HOST);

describe.skipIf(!enabled)("GET /api/health against MySQL", () => {
  afterAll(async () => {
    await (await import("@/server/db/client")).closeDatabase();
  });

  it("answers 200 with every migration applied, and no-store", async () => {
    const { GET } = await import("./route");
    const { MIGRATIONS } = await import("@/server/db/migrations");
    const response = await GET();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");
    const body = await response.json();
    expect(body).toMatchObject({ status: "ok", database: { migrations: MIGRATIONS.length } });
    expect(body.database.ms).toBeLessThan(2_000);
  });

  it("names no host, user, database or password", async () => {
    const { GET } = await import("./route");
    const text = await (await GET()).text();
    for (const key of ["MYSQL_HOST", "MYSQL_USER", "MYSQL_DATABASE", "MYSQL_PASSWORD"]) {
      const value = process.env[key];
      if (value) expect(text).not.toContain(value);
    }
  });
});
