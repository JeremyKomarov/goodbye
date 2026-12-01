import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// Every write under /api/rooms/[slug], tried against room B by room A's player, or with room A's
// admin token (`npm run test:db`): each is refused or touches nothing of B's, and B reads back as
// it was. Joining (`PUT …/me`) is not here: the link is the invitation, so anyone may join any room.
vi.mock("server-only", () => ({}));
const enabled = Boolean(process.env.MYSQL_HOST);
const DAY_MS = 86_400_000;
const TOKEN_A = "room-a-admin-token-of-twenty-characters";
const TOKEN_B = "room-b-admin-token-of-twenty-characters";

interface Player {
  userId: string;
  cookie: string;
}

const call = (
  method: string,
  { cookie, token, body }: { cookie?: string; token?: string; body?: unknown },
) =>
  new Request("http://test", {
    method,
    headers: {
      "content-type": "application/json",
      ...(cookie ? { cookie } : {}),
      ...(token ? { "x-admin-token": token } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

const params = <T extends object>(values: T) => ({
  params: Promise.resolve(values),
});

describe.skipIf(!enabled)(
  "a write from another room against MySQL",
  { timeout: 30_000 },
  () => {
    const rooms = { a: { id: "", slug: "" }, b: { id: "", slug: "" } };
    let playerA: Player;
    let playerB: Player;
    let messageB = 0;
    let slotB = "";

    beforeAll(async () => {
      const { insertRoom } = await import("@/server/db/rooms.repo");
      const { hashToken } = await import("@/server/auth/admin-token");
      const { testSession } = await import("@/server/auth/test-sessions");
      const { savePlayerName } = await import("@/server/db/players.repo");
      const { allSlots } = await import("@/shared/utils/slots");
      const day = new Date(Date.now() + 2 * DAY_MS).toISOString().slice(0, 10);
      const newRoom = (token: string) =>
        insertRoom(
          {
            hostName: "test:db",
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
          hashToken(token),
        );
      const [a, b] = [await newRoom(TOKEN_A), await newRoom(TOKEN_B)];
      rooms.a = { id: a.id, slug: a.slug };
      rooms.b = { id: b.id, slug: b.slug };
      slotB = new Date(allSlots(b)[0].ms).toISOString();
      [playerA, playerB] = [await testSession(), await testSession()];
      await savePlayerName(a.id, playerA.userId, "Player A");
      await savePlayerName(b.id, playerB.userId, "Player B");

      // Room B as it stands before anyone from A tries anything: a goodbye, a reaction, a vote.
      const wall = await import("./wall/route");
      const posted = await wall.POST(
        call("POST", { cookie: playerB.cookie, body: { body: "from room B" } }),
        params({ slug: b.slug }),
      );
      expect(posted.status).toBe(201);
      messageB = (await posted.json()).id;
      const reaction = await import("./wall/[messageId]/reaction/route");
      const reacted = await reaction.PUT(
        call("PUT", { cookie: playerB.cookie, body: { emoji: "❤️" } }),
        params({ slug: b.slug, messageId: String(messageB) }),
      );
      expect(reacted.status).toBe(204);
      const vote = await import("./vote/route");
      const voted = await vote.PUT(
        call("PUT", { cookie: playerB.cookie, body: { slotStart: slotB } }),
        params({ slug: b.slug }),
      );
      expect(voted.status).toBe(204);
    });

    afterAll(async () => {
      const { deleteRoom } = await import("@/server/db/rooms.repo");
      for (const room of Object.values(rooms))
        if (room.id) await deleteRoom(room.id);
      const users = [playerA, playerB]
        .filter(Boolean)
        .map((player) => player.userId);
      await (
        await import("@/server/auth/test-sessions")
      ).deleteTestUsers(users);
    });

    it("refuses a vote in B, and taking one back there leaves B's votes alone", async () => {
      const { PUT, DELETE } = await import("./vote/route");
      const cast = await PUT(
        call("PUT", { cookie: playerA.cookie, body: { slotStart: slotB } }),
        params({ slug: rooms.b.slug }),
      );
      expect(cast.status).toBe(403);
      await DELETE(
        call("DELETE", { cookie: playerA.cookie }),
        params({ slug: rooms.b.slug }),
      );
      const { listVotes } = await import("@/server/db/votes.repo");
      expect((await listVotes(rooms.b.id)).map((vote) => vote.userId)).toEqual([
        playerB.userId,
      ]);
    });

    it("refuses a goodbye on B's wall", async () => {
      const { POST } = await import("./wall/route");
      const posted = await POST(
        call("POST", { cookie: playerA.cookie, body: { body: "not my room" } }),
        params({ slug: rooms.b.slug }),
      );
      expect(posted.status).toBe(403);
      const { listWallMessages } = await import("@/server/db/wall.repo");
      expect(
        (await listWallMessages(rooms.b.id)).map((message) => message.id),
      ).toEqual([messageB]);
    });

    it("refuses a reaction to B's goodbye, through B's link or A's, and can't take B's away", async () => {
      const { PUT, DELETE } = await import("./wall/[messageId]/reaction/route");
      const react = (slug: string) =>
        PUT(
          call("PUT", { cookie: playerA.cookie, body: { emoji: "😂" } }),
          params({ slug, messageId: String(messageB) }),
        );
      expect((await react(rooms.b.slug)).status).toBe(403);
      expect((await react(rooms.a.slug)).status).toBe(403);
      await DELETE(
        call("DELETE", { cookie: playerA.cookie }),
        params({ slug: rooms.a.slug, messageId: String(messageB) }),
      );
      const { listWallReactions } = await import("@/server/db/wall.repo");
      expect(await listWallReactions(rooms.b.id)).toEqual([
        expect.objectContaining({
          messageId: messageB,
          userId: playerB.userId,
          emoji: "❤️",
        }),
      ]);
    });

    it("refuses a score in B", async () => {
      const { POST } = await import("./scores/route");
      const scored = await POST(
        call("POST", {
          cookie: playerA.cookie,
          body: { game: "trivia", score: 100 },
        }),
        params({ slug: rooms.b.slug }),
      );
      expect(scored.status).toBe(403);
      const { listBestScores } = await import("@/server/db/scores.repo");
      expect(await listBestScores(rooms.b.id)).toEqual([]);
    });

    it("refuses A's admin token on B's host page, and on B's goodbye through A's", async () => {
      const admin = await import("./admin/route");
      const locked = await admin.PATCH(
        call("PATCH", { token: TOKEN_A, body: { action: "lock" } }),
        params({ slug: rooms.b.slug }),
      );
      expect(locked.status).toBe(403);
      const { findRoomBySlug } = await import("@/server/db/rooms.repo");
      expect((await findRoomBySlug(rooms.b.slug))?.status).toBe("voting");

      const removal = await import("./admin/messages/[messageId]/route");
      const onB = await removal.DELETE(
        call("DELETE", { token: TOKEN_A }),
        params({ slug: rooms.b.slug, messageId: String(messageB) }),
      );
      expect(onB.status).toBe(403);
      // A's own link and token, B's message id: the delete finds nothing of A's to remove.
      await removal.DELETE(
        call("DELETE", { token: TOKEN_A }),
        params({ slug: rooms.a.slug, messageId: String(messageB) }),
      );
      const { listWallMessages } = await import("@/server/db/wall.repo");
      expect(
        (await listWallMessages(rooms.b.id)).map((message) => message.id),
      ).toEqual([messageB]);
    });

    it("refuses A's admin token as a claim to host B", async () => {
      const { POST } = await import("./hosts/route");
      const claimed = await POST(
        call("POST", { cookie: playerA.cookie, body: { adminToken: TOKEN_A } }),
        params({ slug: rooms.b.slug }),
      );
      expect(claimed.status).toBe(403);
      const { listHostIds } = await import("@/server/db/hosts.repo");
      expect(await listHostIds(rooms.b.id)).not.toContain(playerA.userId);
    });

    it("won't show A's player as here in B, on B's stream or on A's", async () => {
      const bus = await import("@/server/live/room-bus");
      const { POST } = await import("./live/route");
      const seen: unknown[] = [];
      const streamB = bus.openStream(rooms.b.id, (event) => seen.push(event))!;
      const streamA = bus.openStream(rooms.a.id, () => {})!;
      try {
        const here = (stream: string) =>
          POST(
            call("POST", {
              cookie: playerA.cookie,
              body: { kind: "here", stream, isHere: true },
            }),
            params({ slug: rooms.b.slug }),
          );
        expect((await here(streamB)).status).toBe(403);
        expect((await here(streamA)).status).toBe(404);
        expect(JSON.stringify(seen)).not.toContain(playerA.userId);
      } finally {
        bus.closeStream(rooms.b.id, streamB);
        bus.closeStream(rooms.a.id, streamA);
      }
    });
  },
);
