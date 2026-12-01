import "server-only";
import { randomInt } from "node:crypto";
import { customAlphabet } from "nanoid";
import { API_ERROR_CODES, ApiError } from "@/core/api/api-error";
import {
  ROOM_STATUSES, type HostGender, type LeaveReason, type RoomStatus,
} from "@/core/constants/room.const";
import type { Locale } from "@/core/i18n/routing";
import { allSlots } from "@/shared/utils/slots";
import { isDuplicateKey, sql, transaction, type Sql } from "./client";
import { logError } from "@/server/log";

// Rooms and their secrets. The table is `rooms`; the admin token's hash sits apart in
// `room_secrets`, which no read of a room touches (migrations/0001-init.ts).

export interface RoomRecord {
  id: string;
  slug: string;
  hostName: string;
  hostGender: HostGender;
  groupName: string;
  reason: LeaveReason | null;
  timezone: string;
  windowStart: string;
  windowEnd: string;
  dayStartHour: number;
  dayEndHour: number;
  votingClosesAt: string;
  status: RoomStatus;
  lockedSlot: string | null;
  exitedAt: string | null;
  createdAt: string;
  /** The room's one language, set when it is created (plan/10-room-language.md). */
  locale: Locale;
}

export type NewRoom = Omit<RoomRecord, "id" | "slug" | "status" | "lockedSlot" | "exitedAt" |
  "createdAt">;

interface RoomRow {
  id: string;
  slug: string;
  host_name: string;
  host_gender: HostGender;
  group_name: string;
  reason: LeaveReason | null;
  timezone: string;
  window_start: string;
  window_end: string;
  day_start_hour: number;
  day_end_hour: number;
  voting_closes_at: Date;
  status: RoomStatus;
  locked_slot: Date | null;
  exited_at: Date | null;
  created_at: Date;
  locale: Locale;
}

// Lowercase, no 0/o, 1/l/i: a slug gets read aloud and retyped. Matches the table's slug check.
const newSlug = customAlphabet("23456789abcdefghjkmnpqrstuvwxyz", 8);
const SLUG_PATTERN = /^[A-Za-z0-9_-]{6,16}$/;
const SLUG_ATTEMPTS = 3;
const ROOM_COLUMNS = `id, slug, host_name, host_gender, group_name, reason, timezone, window_start,
  window_end, day_start_hour, day_end_hour, voting_closes_at, status, locked_slot, exited_at,
  created_at, locale`;

const iso = (time: Date) => time.toISOString();

const toRecord = (row: RoomRow): RoomRecord => ({
  id: row.id,
  slug: row.slug,
  hostName: row.host_name,
  hostGender: row.host_gender,
  groupName: row.group_name,
  reason: row.reason,
  timezone: row.timezone,
  windowStart: row.window_start,
  windowEnd: row.window_end,
  dayStartHour: row.day_start_hour,
  dayEndHour: row.day_end_hour,
  votingClosesAt: iso(row.voting_closes_at),
  status: row.status,
  lockedSlot: row.locked_slot && iso(row.locked_slot),
  exitedAt: row.exited_at && iso(row.exited_at),
  createdAt: iso(row.created_at),
  locale: row.locale,
});

const failed = () => new ApiError(API_ERROR_CODES.upstream_failed, 502);
/** A database failure is `upstream_failed` to the caller; the cause goes to the server's log. */
const rethrow = (error: unknown): never => {
  if (error instanceof ApiError) throw error;
  logError("db rooms.repo", error);
  throw failed();
};

async function roomWhere(db: Sql, where: string, value: string, lock = false) {
  const [row] = await db.rows<RoomRow>(
    `SELECT ${ROOM_COLUMNS} FROM rooms WHERE ${where} = ?${lock ? " FOR UPDATE" : ""}`,
    [value],
  );
  return row ?? null;
}

/** Inserts the room and its admin-token hash together; neither is left behind without the other. */
export async function insertRoom(room: NewRoom, adminTokenHash: string): Promise<RoomRecord> {
  const id = crypto.randomUUID();
  for (let attempt = 0; attempt < SLUG_ATTEMPTS; attempt++) {
    try {
      const row = await transaction(async (tx) => {
        await tx.run(
          `INSERT INTO rooms (id, slug, host_name, host_gender, group_name, reason, timezone,
             window_start, window_end, day_start_hour, day_end_hour, voting_closes_at, locale)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            id,
            newSlug(),
            room.hostName,
            room.hostGender,
            room.groupName,
            room.reason,
            room.timezone,
            room.windowStart,
            room.windowEnd,
            room.dayStartHour,
            room.dayEndHour,
            new Date(room.votingClosesAt),
            room.locale,
          ],
        );
        await tx.run("INSERT INTO room_secrets (room_id, admin_token_hash) VALUES (?, ?)", [
          id,
          adminTokenHash,
        ]);
        return roomWhere(tx, "id", id);
      });
      if (!row) throw failed();
      return toRecord(row);
    } catch (error) {
      // The slug was taken: draw another.
      if (isDuplicateKey(error)) continue;
      throw error instanceof ApiError ? error : failed();
    }
  }
  throw failed();
}

/** The room, or null for a slug that is malformed or unknown. */
export async function findRoomBySlug(slug: string): Promise<RoomRecord | null> {
  if (!SLUG_PATTERN.test(slug)) return null;
  const row = await roomWhere(await sql(), "slug", slug).catch(rethrow);
  return row && toRecord(row);
}

/** The room's language alone, for the proxy; null for a slug that is malformed or unknown. */
export async function findRoomLocale(slug: string): Promise<Locale | null> {
  if (!SLUG_PATTERN.test(slug)) return null;
  const [row] = await (await sql())
    .rows<{ locale: Locale }>("SELECT locale FROM rooms WHERE slug = ?", [slug])
    .catch(rethrow);
  return row?.locale ?? null;
}

/** The stored hash of the room's admin token, for `tokenMatches` in server/auth/. */
export async function findAdminTokenHash(roomId: string): Promise<string | null> {
  const [row] = await (await sql())
    .rows<{ admin_token_hash: string }>(
      "SELECT admin_token_hash FROM room_secrets WHERE room_id = ?",
      [roomId],
    )
    .catch(rethrow);
  return row?.admin_token_hash ?? null;
}

/** Removes the room and, by cascade, everything in it. */
export async function deleteRoom(roomId: string): Promise<void> {
  await (await sql()).run("DELETE FROM rooms WHERE id = ?", [roomId]).catch(rethrow);
}

/**
 * The hour the room locks to: the most voted, a tie drawn at random (once — the room is locked
 * after); with no votes, the first of the room's hours on or after voting closes. Null when the
 * window has none. Read on the transaction that holds the room's row.
 */
async function winningSlot(tx: Sql, room: RoomRow): Promise<Date | null> {
  const tally = await tx.rows<{ slot_start: Date; votes: number }>(
    "SELECT slot_start, COUNT(*) AS votes FROM votes WHERE room_id = ? GROUP BY slot_start",
    [room.id],
  );
  const most = Math.max(0, ...tally.map((row) => Number(row.votes)));
  const tied = tally.filter((row) => Number(row.votes) === most);
  if (tied.length > 0) return tied[randomInt(tied.length)].slot_start;

  const closesAt = room.voting_closes_at.getTime();
  const first = allSlots({
    timezone: room.timezone,
    windowStart: room.window_start,
    windowEnd: room.window_end,
    dayStartHour: room.day_start_hour,
    dayEndHour: room.day_end_hour,
  }).find((slot) => slot.ms >= closesAt);
  return first ? new Date(first.ms) : null;
}

/**
 * Locks the room to its winning hour once voting time is over: idempotent, and the room's row is
 * held while the hour is drawn, so two callers can't draw twice. Before the close it changes
 * nothing. `locked` is true for the one call that locked it. Null for an unknown slug.
 */
export async function finalizeRoom(
  slug: string,
): Promise<{ room: RoomRecord; locked: boolean } | null> {
  if (!SLUG_PATTERN.test(slug)) return null;
  const result = await transaction(async (tx) => {
    const room = await roomWhere(tx, "slug", slug, true);
    if (!room) return null;
    if (room.status !== ROOM_STATUSES.voting || Date.now() < room.voting_closes_at.getTime())
      return { row: room, locked: false };
    await tx.run("UPDATE rooms SET status = ?, locked_slot = ? WHERE id = ?", [
      ROOM_STATUSES.locked,
      await winningSlot(tx, room),
      room.id,
    ]);
    return { row: (await roomWhere(tx, "id", room.id))!, locked: true };
  }).catch(rethrow);
  return result && { room: toRecord(result.row), locked: result.locked };
}

/** Locks the room now to the leading hour, closing the vote; a room not voting is unchanged. */
export async function lockRoomNow(roomId: string): Promise<RoomRecord> {
  const row = await transaction(async (tx) => {
    const room = await roomWhere(tx, "id", roomId, true);
    if (!room || room.status !== ROOM_STATUSES.voting) return room;
    const now = new Date();
    await tx.run(
      "UPDATE rooms SET status = ?, locked_slot = ?, voting_closes_at = LEAST(voting_closes_at, ?) WHERE id = ?",
      [ROOM_STATUSES.locked, await winningSlot(tx, room), now, roomId],
    );
    return roomWhere(tx, "id", roomId);
  }).catch(rethrow);
  if (!row) throw failed();
  return toRecord(row);
}

/** Opens the vote again until `votingClosesAt`, forgetting the chosen hour and any exit. */
export async function reopenRoom(roomId: string, votingClosesAt: string): Promise<RoomRecord> {
  return updateRoom(
    roomId,
    "status = ?, voting_closes_at = ?, locked_slot = NULL, exited_at = NULL",
    [ROOM_STATUSES.voting, new Date(votingClosesAt)],
  );
}

/** Marks the host's exit, once: a room already exited keeps its first time, and null is returned. */
export async function markExited(roomId: string): Promise<RoomRecord | null> {
  const db = await sql();
  const { affectedRows } = await db
    .run("UPDATE rooms SET status = ?, exited_at = ? WHERE id = ? AND status <> ?", [
      ROOM_STATUSES.exited,
      new Date(),
      roomId,
      ROOM_STATUSES.exited,
    ])
    .catch(rethrow);
  if (affectedRows === 0) return null;
  const row = await roomWhere(db, "id", roomId).catch(rethrow);
  return row && toRecord(row);
}

/** Takes the exit back: to the countdown if an hour was chosen, otherwise to the vote. */
export async function undoExit(room: RoomRecord): Promise<RoomRecord> {
  return updateRoom(room.id, "status = ?, exited_at = NULL", [
    room.lockedSlot ? ROOM_STATUSES.locked : ROOM_STATUSES.voting,
  ]);
}

async function updateRoom(
  roomId: string,
  assignments: string,
  values: (string | Date)[],
): Promise<RoomRecord> {
  const db = await sql();
  await db.run(`UPDATE rooms SET ${assignments} WHERE id = ?`, [...values, roomId]).catch(rethrow);
  const row = await roomWhere(db, "id", roomId).catch(rethrow);
  if (!row) throw failed();
  return toRecord(row);
}
