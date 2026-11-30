import { afterAll, describe, expect, it, vi } from "vitest";

// Against MYSQL_* (`npm run test:db`): a player's code is made once and shown again; a new one ends
// their other sessions but not this one; another browser comes in as them with it, however it is
// typed; a wrong code is refused, and guessing is budgeted. The users are deleted afterwards.
vi.mock("server-only", () => ({}));
const users: string[] = [];
// Each run is its own caller to the limiter, so runs within the hour don't spend one budget.
const RUN_IP = `test-${crypto.randomUUID()}`;

const json = { "content-type": "application/json", "x-forwarded-for": RUN_IP };

const ask = async (cookie: string, fresh = false) => {
  const { POST } = await import("./route");
  const response = await POST(
    new Request("http://test/api/me/login-code", {
      method: "POST",
      headers: { ...json, cookie },
      body: JSON.stringify({ fresh }),
    }),
  );
  expect(response.status).toBe(200);
  return (await response.json()) as { code: string; created: boolean };
};

const signIn = async (body: unknown, headers: Record<string, string> = {}) => {
  const { POST } = await import("../sign-in/route");
  return POST(
    new Request("http://test/api/me/sign-in", {
      method: "POST",
      headers: { ...json, ...headers },
      body: JSON.stringify(body),
    }),
  );
};

const whoIs = async (cookie: string) => {
  const { GET } = await import("../session/route");
  return (
    await (
      await GET(new Request("http://test", { headers: { cookie } }))
    ).json()
  ).user_id;
};

const player = async () => {
  const { testSession } = await import("@/server/auth/test-sessions");
  const session = await testSession();
  users.push(session.userId);
  return session;
};

describe.skipIf(!process.env.MYSQL_HOST)(
  "login codes against MySQL",
  { timeout: 20_000 },
  () => {
    afterAll(async () => {
      const { deleteTestUsers } = await import("@/server/auth/test-sessions");
      await deleteTestUsers(users);
    });

    it("makes a code once, shows it again, and a fresh one ends only the other devices", async () => {
      const { startSession, SESSION_COOKIE } =
        await import("@/server/auth/session");
      const here = await player();
      const made = await ask(here.cookie);
      expect(made).toEqual({
        code: expect.stringMatching(/^[2-9A-HJ-NP-Z]{6}$/),
        created: true,
      });
      expect(await ask(here.cookie)).toEqual({
        code: made.code,
        created: false,
      });

      const elsewhere = `${SESSION_COOKIE}=${await startSession(here.userId)}`;
      const fresh = await ask(here.cookie, true);
      expect(fresh.created).toBe(true);
      expect(fresh.code).not.toBe(made.code);
      expect(await whoIs(here.cookie)).toBe(here.userId);
      expect(await whoIs(elsewhere)).toBeNull();
    });

    it("signs another browser in as the player, however the code is typed", async () => {
      const owner = await player();
      const { code } = await ask(owner.cookie);
      const typed = ` ${code.slice(0, 3).toLowerCase()} ${code.slice(3)} `;

      const somebodyElse = await player();
      const response = await signIn(
        { userId: owner.userId, code: typed },
        { cookie: somebodyElse.cookie },
      );
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ user_id: owner.userId });
      const cookie = response.headers.get("set-cookie")!.split(";")[0];
      expect(await whoIs(cookie)).toBe(owner.userId);
      // The browser stopped being the other player.
      expect(await whoIs(somebodyElse.cookie)).toBeNull();
    });

    it("refuses a wrong code, a player with none, and a sign-in from another site", async () => {
      const owner = await player();
      await ask(owner.cookie);
      for (const body of [
        { userId: owner.userId, code: "WRONG1" },
        { userId: crypto.randomUUID(), code: "ABC234" },
      ]) {
        const response = await signIn(body);
        expect(response.status).toBe(401);
        expect(await response.json()).toEqual({
          error: { code: "wrong_login_code" },
        });
      }
      const crossSite = await signIn(
        { userId: owner.userId, code: "ABC234" },
        { origin: "https://evil.test", host: "test" },
      );
      expect(crossSite.status).toBe(403);
    });

    it("stops guessing at one player's code after ten tries", async () => {
      const owner = await player();
      const { code } = await ask(owner.cookie);
      for (let guess = 0; guess < 10; guess++)
        expect(
          (await signIn({ userId: owner.userId, code: "WRONG1" })).status,
        ).toBe(401);
      const blocked = await signIn({ userId: owner.userId, code });
      expect(blocked.status).toBe(429);
      expect(await blocked.json()).toEqual({
        error: { code: "too_many_attempts" },
      });
    });
  },
);
