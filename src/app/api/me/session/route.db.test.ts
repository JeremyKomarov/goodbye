import { afterAll, describe, expect, it, vi } from "vitest";

// Against MYSQL_* (`npm run test:db`): a browser with no session is given a user and a cookie; one
// with a session keeps its user; "not you?" ends this browser's session alone; a write from
// another site is refused; and new users are budgeted by IP. The users are deleted afterwards.
vi.mock("server-only", () => ({}));
const users: string[] = [];
// Each run is its own caller to the limiter, so runs within the hour don't spend one budget.
const RUN_IP = `test-${crypto.randomUUID()}`;

const call = async (
  method: "GET" | "POST" | "DELETE",
  headers: Record<string, string> = {},
) => {
  const route = await import("./route");
  return route[method](
    new Request("http://test/api/me/session", {
      method,
      headers: { "x-forwarded-for": RUN_IP, ...headers },
    }),
  );
};

/** The `cookie` header the browser sends after a response that set one. */
const cookieFrom = (response: Response) =>
  response.headers.get("set-cookie")!.split(";")[0];

describe.skipIf(!process.env.MYSQL_HOST)(
  "/api/me/session against MySQL",
  () => {
    afterAll(async () => {
      const { deleteTestUsers } = await import("@/server/auth/test-sessions");
      await deleteTestUsers(users);
    });

    it("signs a new browser in as a new user, and keeps it as that user", async () => {
      expect(await (await call("GET")).json()).toEqual({ user_id: null });
      const started = await call("POST");
      expect(started.status).toBe(200);
      const { user_id: userId } = await started.json();
      users.push(userId);
      const setCookie = started.headers.get("set-cookie")!;
      expect(setCookie).toMatch(/^goodbye_session=[\w-]{43};/);
      expect(setCookie).toMatch(/HttpOnly/i);
      expect(setCookie).toMatch(/SameSite=Lax/i);

      const cookie = cookieFrom(started);
      expect(await (await call("GET", { cookie })).json()).toEqual({
        user_id: userId,
      });
      const again = await call("POST", { cookie });
      expect(await again.json()).toEqual({ user_id: userId });
      expect(again.headers.get("set-cookie")).toBeNull();
    });

    it("ends this browser's session alone", async () => {
      const { testSession } = await import("@/server/auth/test-sessions");
      const { startSession, SESSION_COOKIE } =
        await import("@/server/auth/session");
      const here = await testSession();
      users.push(here.userId);
      const elsewhere = `${SESSION_COOKIE}=${await startSession(here.userId)}`;

      const ended = await call("DELETE", { cookie: here.cookie });
      expect(ended.status).toBe(204);
      expect(ended.headers.get("set-cookie")).toMatch(
        /^goodbye_session=;.*Max-Age=0/i,
      );
      expect(await (await call("GET", { cookie: here.cookie })).json()).toEqual(
        { user_id: null },
      );
      expect(await (await call("GET", { cookie: elsewhere })).json()).toEqual({
        user_id: here.userId,
      });
    });

    it("refuses to start or end a session for another site", async () => {
      const headers = { origin: "https://evil.test", host: "test" };
      expect((await call("POST", headers)).status).toBe(403);
      expect((await call("DELETE", headers)).status).toBe(403);
    });

    it("refuses a 31st new user from one address within the hour", async () => {
      const ip = `test-${crypto.randomUUID()}`;
      const start = () => call("POST", { "x-forwarded-for": ip });
      for (let made = 0; made < 30; made++) {
        const response = await start();
        expect(response.status).toBe(200);
        users.push((await response.json()).user_id);
      }
      const limited = await start();
      expect(limited.status).toBe(429);
      expect(await limited.json()).toEqual({ error: { code: "rate_limited" } });
    });
  },
);
