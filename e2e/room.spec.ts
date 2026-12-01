// A visitor's way through a real room: in under a name, a vote, and back after a reload; the same
// player on a second device with their code, and "not you?" on the first; and, in a room the host
// has left, the goodbyes played back. The room is read on the server, which a browser stub can't
// reach, so this one writes: throwaway rooms — through the app's own create handler, or straight
// into the tables for one that has already ended — deleted afterwards with everyone who joined
// them. Like the `*.db.test.ts` files, it skips without MYSQL_* (`.env.local`, loaded by the
// config); CI has a database of its own. The making, seating and deleting are `rooms.ts`'s.
import { expect, test } from "./test";
import {
  createRoom,
  DAY_MS,
  deleteRoom,
  joinRoom,
  newUser,
  ownAddress,
  roomId,
  rows,
  run,
  seatPlayer,
  skipWithoutDatabase,
  TEST_GROUP,
} from "./rooms";

skipWithoutDatabase();

async function countVotes(slug: string) {
  const [{ count }] = await rows<{ count: number }>(
    "SELECT COUNT(*) AS count FROM votes WHERE room_id = ?",
    [await roomId(slug)],
  );
  return Number(count);
}

test("a room's pages stay out of search engines, and the landing doesn't", async ({
  request,
}) => {
  const slug = await createRoom(request);
  try {
    for (const path of [`/r/${slug}`, `/r/${slug}/wall`]) {
      const response = await request.get(path);
      expect(response.headers()["x-robots-tag"]).toContain("noindex");
      expect(await response.text()).toMatch(
        /<meta name="robots" content="noindex/,
      );
    }
    const landing = await request.get("/");
    expect(landing.headers()["x-robots-tag"]).toBeUndefined();
    expect(await landing.text()).not.toContain('name="robots"');
  } finally {
    await deleteRoom(slug);
  }
});

test("joins under a name, votes, and is still in after a reload", async ({
  page,
  request,
}) => {
  const slug = await createRoom(request);

  try {
    await joinRoom(page, slug);

    const chip = page
      .locator("[class*=hour-grid] button[aria-pressed]")
      .first();
    await expect(chip).toBeEnabled({ timeout: 15_000 });
    await chip.click();
    await expect(chip).toHaveAttribute("aria-pressed", "true");
    await expect.poll(() => countVotes(slug), { timeout: 10_000 }).toBe(1);

    await page.reload();
    await expect(
      page.getByRole("textbox", { name: /what's your name/i }),
    ).toHaveCount(0);
    await expect(
      page.locator("[class*=hour-grid] button[aria-pressed=true]"),
    ).toHaveCount(1);
  } finally {
    await deleteRoom(slug);
  }
});

test('comes in on a second device with the code, and "not you?" asks for a name again', async ({
  page,
  browser,
  request,
}) => {
  const slug = await createRoom(request);
  const elsewhere = await browser.newContext();

  try {
    await joinRoom(page, slug, "Dana");
    // The room makes every player a code as they come in.
    const code = async () =>
      (
        await rows<{ code: string }>(
          "SELECT c.code FROM login_codes c JOIN players p ON p.user_id = c.user_id WHERE p.room_id = ?",
          [await roomId(slug)],
        )
      )[0]?.code;
    await expect.poll(code, { timeout: 10_000 }).toBeTruthy();

    const second = await elsewhere.newPage();
    await ownAddress(second);
    await second.goto(`/r/${slug}`);
    await second
      .getByRole("textbox", { name: /what's your name/i })
      .fill("dana");
    await second.getByRole("button", { name: /enter the room/i }).click();
    await second
      .getByRole("textbox", { name: /code/i })
      .fill((await code())!.toLowerCase());
    const signedIn = second.waitForResponse((r) =>
      r.url().endsWith("/api/me/sign-in"),
    );
    await second.getByRole("button", { name: /come in as/i }).click();
    expect((await signedIn).status()).toBe(200);
    await expect(
      second.getByRole("button", { name: /^hi /i }).first(),
    ).toBeVisible();
    const who = async (p: typeof page) =>
      (await (await p.request.get("/api/me/session")).json()).user_id as
        string | null;
    const danaId = await who(page);
    expect(danaId).toBeTruthy();
    expect(await who(second)).toBe(danaId);

    await page.getByRole("button", { name: /^hi /i }).first().click();
    page.once("dialog", (dialog) => void dialog.accept());
    await page.getByRole("button", { name: /use another name/i }).click();
    await expect(
      page.getByRole("textbox", { name: /what's your name/i }),
    ).toBeVisible();
    expect(await who(page)).toBeNull();
    expect(await who(second)).toBe(danaId);
  } finally {
    await elsewhere.close();
    await deleteRoom(slug);
  }
});

test("plays the goodbyes back once the host has left", async ({ page }) => {
  const day = new Date(Date.now() - DAY_MS).toISOString().slice(0, 10);
  const slug = `e2e${Math.random().toString(36).slice(2, 10)}`;
  const id = crypto.randomUUID();
  await run(
    `INSERT INTO rooms (id, slug, host_name, group_name, window_start, window_end, day_start_hour,
       day_end_hour, voting_closes_at, status, locked_slot, exited_at, locale)
     VALUES (?, ?, 'e2e', ?, ?, ?, 9, 22, ?, 'exited', ?, ?, 'en')`,
    [
      id,
      slug,
      TEST_GROUP,
      day,
      day,
      new Date(Date.now() - 2 * DAY_MS),
      new Date(`${day}T09:00:00.000Z`),
      new Date(),
    ],
  );

  try {
    const goodbyes = [
      ["Noa", "see you never"],
      ["Yossi", "bye, and thanks for all the memes"],
    ];
    for (const [name, body] of goodbyes) {
      const userId = await newUser();
      await run(
        "INSERT INTO players (room_id, user_id, display_name) VALUES (?, ?, ?)",
        [id, userId, name],
      );
      await run(
        "INSERT INTO wall_messages (room_id, user_id, display_name, body) VALUES (?, ?, ?, ?)",
        [id, userId, name, body],
      );
    }

    // Seated, not joined: joining is the tests' above.
    await seatPlayer(page, slug);
    await page.goto(`/r/${slug}`);
    // The finale opens by itself once per exit.
    await page.getByRole("button", { name: "Back to the room" }).click();

    await page
      .getByRole("button", { name: "Replay the goodbyes" })
      .first()
      .click();
    const replay = page.getByRole("dialog", { name: "The goodbyes" });
    await expect(replay).toContainText("see you never");
    await expect(replay).toContainText("1 of 2");
    await replay.getByRole("button", { name: "Next goodbye" }).click();
    await expect(replay).toContainText("bye, and thanks for all the memes");
    await expect(replay).toContainText("2 of 2");
    await replay.getByRole("button", { name: "Next goodbye" }).click();
    await expect(replay).toHaveCount(0);
  } finally {
    await deleteRoom(slug);
  }
});
