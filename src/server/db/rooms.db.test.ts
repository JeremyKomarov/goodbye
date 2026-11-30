import { afterAll, describe, expect, it, vi } from "vitest";
import type { NewRoom } from "./rooms.repo";

// Against MYSQL_* (`npm run test:db`): a room is made with its secret, locks to the most voted
// hour once voting is over (a tie to one of the tied), falls back to the first hour after the
// close with no votes, and is exited once. Every room and user made here is deleted afterwards.
vi.mock("server-only", () => ({}));

const HOUR = 3_600_000;
const rooms: string[] = [];
const users: string[] = [];

const repo = () => import("./rooms.repo");
const db = async () => (await import("./client")).sql();

/** A room whose voting closed (or closes) at `closesAt`, its window the day after, 9:00–21:00 UTC. */
async function makeRoom(closesAt: Date) {
  const { insertRoom } = await repo();
  const day = new Date(closesAt.getTime() + 24 * HOUR).toISOString().slice(0, 10);
  const room: NewRoom = {
    hostName: "Dana",
    hostGender: "f",
    groupName: "Repo test — delete me",
    reason: "quit",
    timezone: "UTC",
    windowStart: day,
    windowEnd: day,
    dayStartHour: 9,
    dayEndHour: 21,
    votingClosesAt: closesAt.toISOString(),
    locale: "en",
  };
  const made = await insertRoom(room, "a".repeat(64));
  rooms.push(made.id);
  return { made, day };
}

async function vote(roomId: string, slot: string) {
  const user = crypto.randomUUID();
  users.push(user);
  const run = await db();
  await run.run("INSERT INTO users (id) VALUES (?)", [user]);
  await run.run("INSERT INTO votes (room_id, user_id, slot_start) VALUES (?, ?, ?)", [
    roomId,
    user,
    new Date(slot),
  ]);
}

describe.skipIf(!process.env.MYSQL_HOST)("rooms.repo against MySQL", () => {
  afterAll(async () => {
    const { closeDatabase } = await import("./client");
    const run = await db();
    if (rooms.length) await run.run("DELETE FROM rooms WHERE id IN (?)", [rooms]);
    if (users.length) await run.run("DELETE FROM users WHERE id IN (?)", [users]);
    await closeDatabase();
  });

  it("makes a room with its secret, and finds it by slug", async () => {
    const { findAdminTokenHash, findRoomBySlug, findRoomLocale } = await repo();
    const { made } = await makeRoom(new Date(Date.now() + HOUR));
    expect(made).toMatchObject({ status: "voting", lockedSlot: null, exitedAt: null, locale: "en" });
    expect(made.slug).toMatch(/^[a-z2-9]{8}$/);
    expect(await findRoomBySlug(made.slug)).toEqual(made);
    expect(await findRoomLocale(made.slug)).toBe("en");
    expect(await findAdminTokenHash(made.id)).toBe("a".repeat(64));
    expect(await findRoomBySlug("nope!")).toBeNull();
    expect(await findRoomBySlug("zzzzzzzz")).toBeNull();
  });

  it("changes nothing before voting closes", async () => {
    const { finalizeRoom } = await repo();
    const { made } = await makeRoom(new Date(Date.now() + HOUR));
    expect(await finalizeRoom(made.slug)).toEqual({ room: made, locked: false });
  });

  it("locks to the most voted hour once voting is over, and only once", async () => {
    const { finalizeRoom } = await repo();
    const { made, day } = await makeRoom(new Date(Date.now() - 1000));
    await vote(made.id, `${day}T10:00:00.000Z`);
    await vote(made.id, `${day}T15:00:00.000Z`);
    await vote(made.id, `${day}T15:00:00.000Z`);
    const locked = await finalizeRoom(made.slug);
    expect(locked).toMatchObject({
      room: { status: "locked", lockedSlot: `${day}T15:00:00.000Z` },
      locked: true,
    });
    expect(await finalizeRoom(made.slug)).toEqual({ room: locked!.room, locked: false });
  });

  it("draws a tie among the tied hours", async () => {
    const { finalizeRoom } = await repo();
    const { made, day } = await makeRoom(new Date(Date.now() - 1000));
    await vote(made.id, `${day}T10:00:00.000Z`);
    await vote(made.id, `${day}T12:00:00.000Z`);
    const locked = await finalizeRoom(made.slug);
    expect([`${day}T10:00:00.000Z`, `${day}T12:00:00.000Z`]).toContain(locked?.room.lockedSlot);
  });

  it("with no votes, locks to the first hour after the close", async () => {
    const { finalizeRoom } = await repo();
    const { made, day } = await makeRoom(new Date(Date.now() - 1000));
    expect(await finalizeRoom(made.slug)).toMatchObject({
      room: { lockedSlot: `${day}T09:00:00.000Z` },
    });
  });

  it("locks now on the host's word, closing the vote", async () => {
    const { lockRoomNow } = await repo();
    const { made, day } = await makeRoom(new Date(Date.now() + HOUR));
    await vote(made.id, `${day}T20:00:00.000Z`);
    const locked = await lockRoomNow(made.id);
    expect(locked).toMatchObject({ status: "locked", lockedSlot: `${day}T20:00:00.000Z` });
    expect(Date.parse(locked.votingClosesAt)).toBeLessThanOrEqual(Date.now());
  });

  it("is exited once, then reopened", async () => {
    const { markExited, reopenRoom, undoExit } = await repo();
    const { made } = await makeRoom(new Date(Date.now() + HOUR));
    const exited = await markExited(made.id);
    expect(exited).toMatchObject({ status: "exited" });
    expect(await markExited(made.id)).toBeNull();
    expect(await undoExit(exited!)).toMatchObject({ status: "voting", exitedAt: null });
    const closesAt = new Date(Date.now() + 2 * HOUR).toISOString();
    expect(await reopenRoom(made.id, closesAt)).toMatchObject({ votingClosesAt: closesAt });
  });
});
