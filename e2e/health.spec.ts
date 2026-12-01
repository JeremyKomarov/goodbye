// `/api/health` on the running app: up, naming the commit it was built from, answered at request
// time rather than prerendered at build — the uptime moves between two asks — and never cached.
import { expect, test } from "./test";
import { skipWithoutDatabase } from "./rooms";

skipWithoutDatabase();

test("answers up, with the commit, fresh on every ask", async ({ request }) => {
  const first = await request.get("/api/health");
  expect(first.status()).toBe(200);
  expect(first.headers()["cache-control"]).toContain("no-store");
  const body = await first.json();
  expect(body.status).toBe("ok");
  expect(body.commit).toMatch(/^[0-9a-f]{40}$/);

  await new Promise((resolve) => setTimeout(resolve, 1_200));
  const second = await (await request.get("/api/health")).json();
  expect(second.uptime).toBeGreaterThan(body.uptime);
});

test("answers HEAD too, for an uptime check that asks that way", async ({ request }) => {
  expect((await request.head("/api/health")).status()).toBe(200);
});
