import { afterAll, describe, expect, it, vi } from "vitest";

// Against MYSQL_* (`npm run test:db`): a key is counted within its window and refused past `max`,
// also when the hits arrive at once. The test's keys are deleted afterwards.
vi.mock("server-only", () => ({}));
const key = `test:${crypto.randomUUID()}`;

describe.skipIf(!process.env.MYSQL_HOST)("hitRateLimit against MySQL", () => {
  afterAll(async () => {
    const { closeDatabase, sql } = await import("./client");
    await (await sql()).run("DELETE FROM rate_limits WHERE rate_key LIKE ?", [`${key}%`]);
    await closeDatabase();
  });

  it("passes the first max hits and refuses the next", async () => {
    const { hitRateLimit } = await import("./rate-limits.repo");
    const answers = [];
    for (let hit = 0; hit < 3; hit++) answers.push(await hitRateLimit(key, 3600, 2));
    expect(answers).toEqual([true, true, false]);
  });

  it("lets exactly max through when the hits arrive together", async () => {
    const { hitRateLimit } = await import("./rate-limits.repo");
    const answers = await Promise.all(
      Array.from({ length: 12 }, () => hitRateLimit(`${key}:burst`, 3600, 5)),
    );
    expect(answers.filter(Boolean)).toHaveLength(5);
  });
});
