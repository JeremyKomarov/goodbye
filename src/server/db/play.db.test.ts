import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { NewRoom } from "./rooms.repo";

// Against MYSQL_* (`npm run test:db`): the rules Postgres held in policies and triggers, now in
// the repos — names, who may vote and until when, the best scores and closed games, the wall's
// gap and its reactions. Every room and user made here is deleted afterwards.
vi.mock("server-only", () => ({}));

const HOUR = 3_600_000;
const rooms: string[] = [];
const users: string[] = [];

const db = async () => (await import("./client")).sql();

async function user() {
  const id = crypto.randomUUID();
  users.push(id);
  await (await db()).run("INSERT INTO users (id) VALUES (?)", [id]);
  return id;
}

/** A room whose vote closes in an hour, on the next day's 9:00–21:00 UTC. */
async function room(hostName = "Dana") {
  const { insertRoom } = await import("./rooms.repo");
  const closesAt = new Date(Date.now() + HOUR);
  const day = new Date(Date.now() + 26 * HOUR).toISOString().slice(0, 10);
  const made: NewRoom = {
    hostName,
    hostGender: "f",
    groupName: "Play test — delete me",
    reason: null,
    timezone: "UTC",
    windowStart: day,
    windowEnd: day,
    dayStartHour: 9,
    dayEndHour: 21,
    votingClosesAt: closesAt.toISOString(),
    locale: "he",
  };
  const record = await insertRoom(made, "b".repeat(64));
  rooms.push(record.id);
  return {
    id: record.id,
    slot: (hour: number) =>
      `${day}T${String(hour).padStart(2, "0")}:00:00.000Z`,
  };
}

const code = (error: unknown) => (error as { code?: string }).code;

describe.skipIf(!process.env.MYSQL_HOST)(
  "players, votes, scores and the wall against MySQL",
  () => {
    afterAll(async () => {
      const { closeDatabase } = await import("./client");
      const run = await db();
      if (rooms.length)
        await run.run("DELETE FROM rooms WHERE id IN (?)", [rooms]);
      if (users.length)
        await run.run("DELETE FROM users WHERE id IN (?)", [users]);
      await closeDatabase();
    });

    describe("names", () => {
      let roomId = "";
      let host = "";
      beforeAll(async () => {
        roomId = (await room("Dana Levi")).id;
        host = await user();
        const { addHost } = await import("./hosts.repo");
        await addHost(roomId, host);
        await addHost(roomId, host);
      });

      it("joins, renames, and lists oldest first", async () => {
        const { listPlayers, isPlayer, savePlayerName } =
          await import("./players.repo");
        const first = await user();
        const second = await user();
        await savePlayerName(roomId, first, "Avi");
        await savePlayerName(roomId, second, "Noa");
        await savePlayerName(roomId, first, "Avi K");
        expect(await isPlayer(roomId, first)).toBe(true);
        expect(await isPlayer(roomId, crypto.randomUUID())).toBe(false);
        expect(await listPlayers(roomId)).toEqual([
          { userId: first, displayName: "Avi K" },
          { userId: second, displayName: "Noa" },
        ]);
      });

      it("refuses another player's name however it is spaced or cased", async () => {
        const { savePlayerName } = await import("./players.repo");
        await expect(
          savePlayerName(roomId, await user(), "  avi   k "),
        ).rejects.toSatisfy((error) => code(error) === "name_taken");
      });

      it("keeps the host's name for the host's devices", async () => {
        const { listHostIds } = await import("./hosts.repo");
        const { savePlayerName } = await import("./players.repo");
        await expect(
          savePlayerName(roomId, await user(), "dana levi"),
        ).rejects.toSatisfy((error) => code(error) === "name_taken");
        await savePlayerName(roomId, host, "Dana Levi");
        const secondDevice = await user();
        const { addHost } = await import("./hosts.repo");
        await addHost(roomId, secondDevice);
        await savePlayerName(roomId, secondDevice, "Dana Levi");
        expect(new Set(await listHostIds(roomId))).toEqual(
          new Set([host, secondDevice]),
        );
      });

      it("gives one name to one of two people taking it at once", async () => {
        const { savePlayerName } = await import("./players.repo");
        const takers = await Promise.all([user(), user(), user()]);
        const results = await Promise.allSettled(
          takers.map((taker) => savePlayerName(roomId, taker, "Same")),
        );
        expect(
          results.filter((result) => result.status === "fulfilled"),
        ).toHaveLength(1);
      });
    });

    describe("votes", () => {
      it("are cast and moved by a player, never by the host or a stranger", async () => {
        const { addHost } = await import("./hosts.repo");
        const { savePlayerName } = await import("./players.repo");
        const { listVotes, saveVote, withdrawVote, deleteVoteOf } =
          await import("./votes.repo");
        const { id, slot } = await room();
        const voter = await user();
        const host = await user();
        await savePlayerName(id, voter, "Voter");
        await addHost(id, host);
        await savePlayerName(id, host, "Dana");

        await saveVote(id, voter, slot(10));
        await saveVote(id, voter, slot(12));
        expect(await listVotes(id)).toEqual([
          { userId: voter, slotStart: slot(12) },
        ]);

        await expect(saveVote(id, host, slot(10))).rejects.toSatisfy(
          (error) => code(error) === "forbidden",
        );
        await expect(saveVote(id, await user(), slot(10))).rejects.toSatisfy(
          (error) => code(error) === "forbidden",
        );

        await withdrawVote(id, voter);
        expect(await listVotes(id)).toEqual([]);
        await saveVote(id, voter, slot(11));
        await deleteVoteOf(id, voter);
        expect(await listVotes(id)).toEqual([]);
      });

      it("are refused, and stay, once voting has closed", async () => {
        const { savePlayerName } = await import("./players.repo");
        const { listVotes, saveVote, withdrawVote } =
          await import("./votes.repo");
        const { id, slot } = await room();
        const voter = await user();
        await savePlayerName(id, voter, "Late");
        await saveVote(id, voter, slot(10));
        await (
          await db()
        ).run("UPDATE rooms SET voting_closes_at = ? WHERE id = ?", [
          new Date(Date.now() - 1000),
          id,
        ]);
        await expect(saveVote(id, voter, slot(11))).rejects.toSatisfy(
          (error) => code(error) === "forbidden",
        );
        await withdrawVote(id, voter);
        expect(await listVotes(id)).toEqual([
          { userId: voter, slotStart: slot(10) },
        ]);
      });
    });

    describe("scores", () => {
      it("keep each player's best, Runaway's lowest, and close when the host leaves", async () => {
        const { savePlayerName } = await import("./players.repo");
        const { insertScore, listBestScores } = await import("./scores.repo");
        const { markExited } = await import("./rooms.repo");
        const { id } = await room();
        const player = await user();
        const stranger = await user();
        await savePlayerName(id, player, "Gamer");
        await insertScore(id, player, "trivia", 300);
        await insertScore(id, player, "trivia", 900);
        await insertScore(id, player, "runaway", 4000);
        await insertScore(id, player, "runaway", 2500);
        await insertScore(id, stranger, "trivia", 1200);

        const best = await listBestScores(id);
        expect(best).toHaveLength(2);
        expect(best).toEqual(
          expect.arrayContaining([
            {
              game: "trivia",
              userId: player,
              displayName: "Gamer",
              score: 900,
            },
            {
              game: "runaway",
              userId: player,
              displayName: "Gamer",
              score: 2500,
            },
          ]),
        );

        await markExited(id);
        await expect(insertScore(id, player, "catch", 10)).rejects.toSatisfy(
          (error) => code(error) === "games_closed",
        );
      });
    });

    describe("the wall", () => {
      it("posts under the player's name, three seconds apart, and never for a stranger", async () => {
        const { savePlayerName } = await import("./players.repo");
        const { countWallMessages, insertWallMessage, listWallMessages } =
          await import("./wall.repo");
        const { id } = await room();
        const poster = await user();
        await savePlayerName(id, poster, "Poster");
        const message = await insertWallMessage(id, poster, "Bye all");
        expect(message).toMatchObject({
          userId: poster,
          displayName: "Poster",
          body: "Bye all",
        });
        await expect(insertWallMessage(id, poster, "Again")).rejects.toSatisfy(
          (error) => code(error) === "too_fast",
        );
        await expect(
          insertWallMessage(id, await user(), "Hi"),
        ).rejects.toSatisfy((error) => code(error) === "too_fast");
        expect(await listWallMessages(id)).toEqual([message]);
        expect(await countWallMessages(id)).toBe(1);
      });

      it("takes one reaction per person per message, from players, on the room's own messages", async () => {
        const { savePlayerName } = await import("./players.repo");
        const {
          deleteWallMessage,
          findWallMessage,
          insertWallMessage,
          listWallReactions,
          removeReaction,
          saveReaction,
        } = await import("./wall.repo");
        const { id } = await room();
        const other = await room();
        const poster = await user();
        const fan = await user();
        await savePlayerName(id, poster, "Poster");
        await savePlayerName(id, fan, "Fan");
        await savePlayerName(other.id, poster, "Poster");
        const message = await insertWallMessage(id, poster, "Bye");
        const elsewhere = await insertWallMessage(
          other.id,
          poster,
          "Bye there",
        );

        await saveReaction({
          roomId: id,
          messageId: message.id,
          userId: fan,
          emoji: "❤️",
        });
        await saveReaction({
          roomId: id,
          messageId: message.id,
          userId: fan,
          emoji: "❤️",
        });
        await saveReaction({
          roomId: id,
          messageId: message.id,
          userId: fan,
          emoji: "🔥",
        });
        expect(await listWallReactions(id)).toEqual([
          { messageId: message.id, userId: fan, emoji: "🔥" },
        ]);

        await expect(
          saveReaction({
            roomId: id,
            messageId: message.id,
            userId: await user(),
            emoji: "😂",
          }),
        ).rejects.toSatisfy((error) => code(error) === "forbidden");
        await expect(
          saveReaction({
            roomId: id,
            messageId: elsewhere.id,
            userId: fan,
            emoji: "😂",
          }),
        ).rejects.toSatisfy((error) => code(error) === "forbidden");

        await removeReaction(message.id, fan);
        expect(await listWallReactions(id)).toEqual([]);
        await saveReaction({
          roomId: id,
          messageId: message.id,
          userId: fan,
          emoji: "👏",
        });
        await deleteWallMessage(id, message.id);
        expect(await findWallMessage(id, message.id)).toBeNull();
        expect(await listWallReactions(id)).toEqual([]);
      });
    });
  },
);
