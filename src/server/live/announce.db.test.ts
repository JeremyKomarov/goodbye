import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { LiveEvent, RoomTable } from "@/shared/api/live.dto";

// Against MYSQL_* (`npm run test:db`): every handler that writes to a room tells the screens on it
// which table changed — and a write that changes nothing, or is refused, tells them nothing. A
// stream is opened on the bus, as the live route does, and listens. Cleaned up afterwards.
vi.mock("server-only", () => ({}));
const DAY_MS = 86_400_000;
const ADMIN_TOKEN = "an-admin-token-for-the-announce-test";

describe.skipIf(!process.env.MYSQL_HOST)(
  "writes announce their table",
  { timeout: 30_000 },
  () => {
    const rooms: string[] = [];
    const users: string[] = [];
    const heard: RoomTable[] = [];
    let slug = "";
    let roomId = "";
    let player = { userId: "", cookie: "" };
    let host = { userId: "", cookie: "" };
    let firstSlot = "";

    beforeAll(async () => {
      const { insertRoom } = await import("@/server/db/rooms.repo");
      const { hashToken } = await import("@/server/auth/admin-token");
      const { testSession } = await import("@/server/auth/test-sessions");
      const { openStream } = await import("./room-bus");
      const { allSlots } = await import("@/shared/utils/slots");
      const day = new Date(Date.now() + 2 * DAY_MS).toISOString().slice(0, 10);
      const room = await insertRoom(
        {
          hostName: "Host Live",
          hostGender: "f",
          groupName: "test:db — delete me",
          reason: null,
          timezone: "Asia/Jerusalem",
          windowStart: day,
          windowEnd: day,
          dayStartHour: 9,
          dayEndHour: 22,
          votingClosesAt: new Date(Date.now() + DAY_MS).toISOString(),
          locale: "en",
        },
        hashToken(ADMIN_TOKEN),
      );
      rooms.push(room.id);
      ({ slug } = room);
      roomId = room.id;
      firstSlot = new Date(allSlots(room)[0].ms).toISOString();
      player = await testSession();
      host = await testSession();
      users.push(player.userId, host.userId);
      openStream(roomId, (event: LiveEvent) => {
        if (event.type === "change") heard.push(event.table);
      });
    });

    afterAll(async () => {
      const { deleteRoom } = await import("@/server/db/rooms.repo");
      const { deleteTestUsers } = await import("@/server/auth/test-sessions");
      await Promise.all(rooms.map(deleteRoom));
      await deleteTestUsers(users);
    });

    /** Calls a handler, expects `status`, and answers what the stream heard meanwhile. */
    async function heardFrom(call: () => Promise<Response>, status: number) {
      heard.length = 0;
      const response = await call();
      expect(response.status).toBe(status);
      return [...heard];
    }

    const request = (
      method: string,
      cookie: string,
      body?: unknown,
      admin = false,
    ) =>
      new Request("http://test", {
        method,
        headers: {
          "content-type": "application/json",
          cookie,
          ...(admin ? { "x-admin-token": ADMIN_TOKEN } : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    const params = () => Promise.resolve({ slug });

    it("a player joining and renaming, and the host claiming the room", async () => {
      const me = await import("@/app/api/rooms/[slug]/me/route");
      const hosts = await import("@/app/api/rooms/[slug]/hosts/route");
      const join = (name: string) =>
        me.PUT(request("PUT", player.cookie, { name }), { params: params() });
      expect(await heardFrom(() => join("Noa"), 204)).toEqual(["players"]);
      expect(await heardFrom(() => join("Host Live"), 409)).toEqual([]);
      const claim = () =>
        hosts.POST(request("POST", host.cookie, { adminToken: ADMIN_TOKEN }), {
          params: params(),
        });
      expect(await heardFrom(claim, 204)).toEqual(["room_hosts", "votes"]);
    });

    it("a vote, moved and taken back", async () => {
      const vote = await import("@/app/api/rooms/[slug]/vote/route");
      const cast = () =>
        vote.PUT(request("PUT", player.cookie, { slotStart: firstSlot }), {
          params: params(),
        });
      expect(await heardFrom(cast, 204)).toEqual(["votes"]);
      const withdraw = () =>
        vote.DELETE(request("DELETE", player.cookie), { params: params() });
      expect(await heardFrom(withdraw, 204)).toEqual(["votes"]);
    });

    it("a goodbye, a reaction to it, and the host deleting it", async () => {
      const wall = await import("@/app/api/rooms/[slug]/wall/route");
      const reaction =
        await import("@/app/api/rooms/[slug]/wall/[messageId]/reaction/route");
      const adminMessage =
        await import("@/app/api/rooms/[slug]/admin/messages/[messageId]/route");
      heard.length = 0;
      const posted = await wall.POST(
        request("POST", player.cookie, { body: "bye" }),
        { params: params() },
      );
      expect(posted.status).toBe(201);
      expect(heard).toEqual(["wall_messages"]);
      const messageId = String((await posted.json()).id);
      const on = () => Promise.resolve({ slug, messageId });

      const react = () =>
        reaction.PUT(request("PUT", player.cookie, { emoji: "❤️" }), {
          params: on(),
        });
      expect(await heardFrom(react, 204)).toEqual(["wall_reactions"]);
      const unreact = () =>
        reaction.DELETE(request("DELETE", player.cookie), { params: on() });
      expect(await heardFrom(unreact, 204)).toEqual(["wall_reactions"]);
      const remove = () =>
        adminMessage.DELETE(request("DELETE", "", undefined, true), {
          params: on(),
        });
      expect(await heardFrom(remove, 204)).toEqual(["wall_messages"]);
    });

    it("a score", async () => {
      const scores = await import("@/app/api/rooms/[slug]/scores/route");
      const submit = () =>
        scores.POST(
          request("POST", player.cookie, { game: "trivia", score: 300 }),
          { params: params() },
        );
      expect(await heardFrom(submit, 204)).toEqual(["scores"]);
    });

    it("the host's actions, but not one that changes nothing", async () => {
      const admin = await import("@/app/api/rooms/[slug]/admin/route");
      const act = (action: string) =>
        admin.PATCH(request("PATCH", "", { action }, true), {
          params: params(),
        });
      expect(await heardFrom(() => act("undo_exit"), 200)).toEqual([]);
      expect(await heardFrom(() => act("exit"), 200)).toEqual(["rooms"]);
      expect(await heardFrom(() => act("exit"), 200)).toEqual([]);
      expect(await heardFrom(() => act("undo_exit"), 200)).toEqual(["rooms"]);
    });

    it("the room locking at the close, once however many screens ask", async () => {
      const { insertRoom } = await import("@/server/db/rooms.repo");
      const { openStream } = await import("./room-bus");
      const finalize = await import("@/app/api/rooms/[slug]/finalize/route");
      const day = new Date(Date.now() + 2 * DAY_MS).toISOString().slice(0, 10);
      const closed = await insertRoom(
        {
          hostName: "Host Live",
          hostGender: "f",
          groupName: "test:db — delete me",
          reason: null,
          timezone: "Asia/Jerusalem",
          windowStart: day,
          windowEnd: day,
          dayStartHour: 9,
          dayEndHour: 22,
          votingClosesAt: new Date(Date.now() - 60_000).toISOString(),
          locale: "en",
        },
        "not-a-real-hash",
      );
      rooms.push(closed.id);
      const changes: RoomTable[] = [];
      openStream(closed.id, (event: LiveEvent) => {
        if (event.type === "change") changes.push(event.table);
      });
      const ask = () =>
        finalize.POST(new Request("http://test", { method: "POST" }), {
          params: Promise.resolve({ slug: closed.slug }),
        });
      const answers = await Promise.all([ask(), ask(), ask()]);
      expect(answers.map((answer) => answer.status)).toEqual([200, 200, 200]);
      expect(changes).toEqual(["rooms"]);
    });
  },
);
