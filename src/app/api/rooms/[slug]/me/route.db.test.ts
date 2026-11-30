import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// Joining against the real project (`npm run test:db`): two players and a host, through
// the handlers, with the database's own name rules. The room and the users are deleted afterwards.
vi.mock("server-only", () => ({}));
const enabled = Boolean(process.env.MYSQL_HOST);
const DAY_MS = 86_400_000;

// A player's session, made straight in the database rather than spending the per-IP budget for new
// users (server/auth/test-sessions.ts).
const newPlayer = async () => (await import("@/server/auth/test-sessions")).testSession();

const call = (url: string, method: string, cookie: string, body: unknown) =>
  new Request(url, {
    method,
    headers: { "content-type": "application/json", cookie },
    body: JSON.stringify(body),
  });

describe.skipIf(!enabled)("joining a room against MySQL", { timeout: 20_000 }, () => {
  let slug = "";
  let roomId = "";
  const adminToken = "admin-token-for-test-db";
  const users: { cookie: string; userId: string }[] = [];

  beforeAll(async () => {
    const { insertRoom } = await import("@/server/db/rooms.repo");
    const { hashToken } = await import("@/server/auth/admin-token");
    const day = new Date(Date.now() + 2 * DAY_MS).toISOString().slice(0, 10);
    const room = await insertRoom(
      {
        hostName: "Host Test",
        hostGender: "f",
        groupName: "test:db — delete me",
        reason: null,
        timezone: "Asia/Jerusalem",
        windowStart: day,
        windowEnd: day,
        dayStartHour: 9,
        dayEndHour: 22,
        votingClosesAt: new Date(Date.now() + DAY_MS).toISOString(),
        locale: "he",
      },
      hashToken(adminToken),
    );
    slug = room.slug;
    roomId = room.id;
    for (let i = 0; i < 3; i++) users.push(await newPlayer());
  });

  afterAll(async () => {
    const { deleteRoom } = await import("@/server/db/rooms.repo");
    if (roomId) await deleteRoom(roomId);
    await (await import("@/server/auth/test-sessions")).deleteTestUsers(users.map((u) => u.userId));
  });

  const join = async (user: { cookie: string }, name: string) => {
    const { PUT } = await import("./route");
    const request = call(`http://test/api/rooms/${slug}/me`, "PUT", user.cookie, { name });
    return PUT(request, { params: Promise.resolve({ slug }) });
  };

  const claim = async (user: { cookie: string }, token: string) => {
    const { POST } = await import("../hosts/route");
    const request = call(`http://test/api/rooms/${slug}/hosts`, "POST", user.cookie, {
      adminToken: token,
    });
    return POST(request, { params: Promise.resolve({ slug }) });
  };

  it("lets a player in, and renames them on a second call", async () => {
    expect((await join(users[0], "Dana")).status).toBe(204);
    expect((await join(users[0], "Dana L")).status).toBe(204);
  });

  it("refuses a name someone has, however it is spaced or cased", async () => {
    const response = await join(users[1], "  dana   l ");
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: { code: "name_taken", field: "name" } });
  });

  it("keeps the host's name for the host", async () => {
    expect((await join(users[1], "Host Test")).status).toBe(409);
    expect((await claim(users[2], "wrong")).status).toBe(403);
    expect((await claim(users[2], adminToken)).status).toBe(204);
    expect((await claim(users[2], adminToken)).status).toBe(204);
    expect((await join(users[2], "Host Test")).status).toBe(204);
  });

  it("refuses a caller with no session", async () => {
    const { PUT } = await import("./route");
    const request = new Request(`http://test/api/rooms/${slug}/me`, {
      method: "PUT",
      body: JSON.stringify({ name: "Nobody" }),
    });
    expect((await PUT(request, { params: Promise.resolve({ slug }) })).status).toBe(401);
  });

  it("shows the players and the host in the room", async () => {
    const { GET } = await import("../route");
    const response = await GET(new Request(`http://test/api/rooms/${slug}`), {
      params: Promise.resolve({ slug }),
    });
    const body = await response.json();
    expect(body.players.map((p: { display_name: string }) => p.display_name).sort()).toEqual([
      "Dana L",
      "Host Test",
    ]);
    expect(body.host_ids).toEqual([users[2].userId]);
  });
});
