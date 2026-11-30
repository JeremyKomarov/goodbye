// The throwaway rooms the specs that write play in: made through the app's own create handler (or
// straight into the tables), joined as a visitor, and deleted after with everyone who joined.
// Every one is "e2e — delete me", so `sweep.ts` catches any a killed run leaves behind.
import { createHash, randomBytes } from "node:crypto";
import { expect, test, type APIRequestContext, type Page } from "./test";
import { hasDatabase, rows, run } from "./database";
import { LOGIN_CODE_ALPHABET, LOGIN_CODE_LENGTH } from "@/core/constants/login.const";
import { STORAGE_KEYS } from "@/core/constants/storage-keys.const";

export const DAY_MS = 86_400_000;
export const TEST_GROUP = "e2e — delete me";
// The app's session cookie (src/server/auth/session.ts), which a seated player's browser holds.
const SESSION_COOKIE = "goodbye_session";

export { rows, run };

/**
 * Skips the spec without a database (MYSQL_* in `.env.local`). CI has one of its own, so there a
 * missing database fails the run instead of skipping the specs that write.
 */
export function skipWithoutDatabase() {
  if (process.env.CI && !hasDatabase())
    throw new Error("CI runs the specs that write against its own database, and MYSQL_HOST is unset.");
  test.skip(!hasDatabase(), "needs MYSQL_* in .env.local, as `npm run test:db` does");
}

/** The room's id, by its slug. */
export async function roomId(slug: string): Promise<string> {
  const [room] = await rows<{ id: string }>("SELECT id FROM rooms WHERE slug = ?", [slug]);
  expect(room).toBeDefined();
  return room.id;
}

/** A room open for voting, made as a host would, in English; its slug. */
export async function createRoom(request: APIRequestContext) {
  // Its own made-up IP: the dev server keeps a sent `x-forwarded-for`, so runs within the hour
  // don't spend one room budget (docs/DECISIONS.md #15).
  const created = await request.post("/api/rooms", {
    headers: { "x-forwarded-for": `e2e-${crypto.randomUUID()}` },
    data: {
      hostName: "e2e",
      hostGender: "f",
      groupName: TEST_GROUP,
      reason: "quit",
      timezone: "Asia/Jerusalem",
      windowStart: new Date(Date.now() + 2 * DAY_MS).toISOString().slice(0, 10),
      days: 1,
      dayStartHour: 9,
      dayEndHour: 22,
      votingClosesAt: new Date(Date.now() + DAY_MS).toISOString(),
      locale: "en",
    },
  });
  expect(created.status()).toBe(201);
  return ((await created.json()) as { slug: string }).slug;
}

/**
 * An address of the page's own, as `createRoom` gives its request: the dev server keeps a sent
 * `x-forwarded-for`, so the runs of an hour don't spend one budget of new browsers between them.
 */
export async function ownAddress(page: Page) {
  await page.setExtraHTTPHeaders({ "x-forwarded-for": `e2e-${crypto.randomUUID()}` });
}

/** In through the join gate, under `name`, and waits until the room has saved it. */
export async function joinRoom(page: Page, slug: string, name = "Dana") {
  await ownAddress(page);
  await page.goto(`/r/${slug}`);
  await page.getByRole("textbox", { name: /what's your name/i }).fill(name);
  const joined = page.waitForResponse(
    (r) => r.url().endsWith(`/rooms/${slug}/me`) && r.request().method() === "PUT",
  );
  await page.getByRole("button", { name: /enter/i }).click();
  expect((await joined).ok()).toBe(true);
}

/** A user, with nothing else yet; their id. */
export async function newUser(): Promise<string> {
  const userId = crypto.randomUUID();
  await run("INSERT INTO users (id) VALUES (?)", [userId]);
  return userId;
}

/**
 * A player already in the room, signed in on `page` before it loads — for a spec about what comes
 * after joining; the join gate itself is `room.spec.ts`'s. Straight into the tables: a user, their
 * seat and their login code, and a session whose cookie the page's browser holds. The code is
 * kept on the device too, so the room doesn't make one.
 */
export async function seatPlayer(page: Page, slug: string, name = "Dana") {
  const userId = await newUser();
  await run("INSERT INTO players (room_id, user_id, display_name) VALUES (?, ?, ?)", [
    await roomId(slug),
    userId,
    name,
  ]);
  const code = Array.from(
    crypto.getRandomValues(new Uint32Array(LOGIN_CODE_LENGTH)),
    (n) => LOGIN_CODE_ALPHABET[n % LOGIN_CODE_ALPHABET.length],
  ).join("");
  await run("INSERT INTO login_codes (user_id, code) VALUES (?, ?)", [userId, code]);

  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  await run("INSERT INTO sessions (token_hash, user_id) VALUES (?, ?)", [tokenHash, userId]);
  const baseURL = test.info().project.use.baseURL!;
  await page.context().addCookies([{ name: SESSION_COOKIE, value: token, url: baseURL }]);
  await page.addInitScript(
    ([key, value]) => localStorage.setItem(key, value),
    [STORAGE_KEYS.loginCode(userId), code] as const,
  );
  return { userId, code };
}

/** The room and everyone who joined it: users who were in no other room go too, with their codes. */
export async function deleteRoom(slug: string) {
  const [room] = await rows<{ id: string }>("SELECT id FROM rooms WHERE slug = ?", [slug]);
  if (!room) return;
  const players = await rows<{ user_id: string }>("SELECT user_id FROM players WHERE room_id = ?", [
    room.id,
  ]);
  await run("DELETE FROM rooms WHERE id = ?", [room.id]);
  const userIds = players.map((player) => player.user_id);
  if (userIds.length)
    await run(
      "DELETE FROM users WHERE id IN (?) AND NOT EXISTS (SELECT 1 FROM players p WHERE p.user_id = users.id)",
      [userIds],
    );
}
