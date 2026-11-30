import { beforeEach, describe, expect, it, vi } from "vitest";
import type { LiveEvent } from "@/shared/api/live.dto";

vi.mock("server-only", () => ({}));

// Each case its own bus: the map lives on globalThis, so it is cleared between cases.
beforeEach(() => {
  delete (globalThis as Record<symbol, unknown>)[Symbol.for("goodbye.room-bus")];
  vi.resetModules();
});

const load = () => import("./room-bus");

/** A screen on the room: what it was sent, and its stream id. */
async function screen(roomId = "room-1") {
  const { openStream } = await load();
  const events: LiveEvent[] = [];
  const id = openStream(roomId, (event) => void events.push(event))!;
  return { id, events };
}

const DANA = { userId: "u-dana", name: "Dana" };

describe("the room bus", () => {
  it("greets a stream with its id and who is here", async () => {
    const { id, events } = await screen();
    expect(events).toEqual([
      { type: "hello", stream: id },
      { type: "presence", peers: [] },
    ]);
  });

  it("sends a table's change to every stream on that room alone", async () => {
    const { announce } = await load();
    const a = await screen();
    const b = await screen();
    const elsewhere = await screen("room-2");
    announce("room-1", "votes");
    expect(a.events.at(-1)).toEqual({ type: "change", table: "votes" });
    expect(b.events.at(-1)).toEqual({ type: "change", table: "votes" });
    expect(elsewhere.events.at(-1)).toEqual({ type: "presence", peers: [] });
  });

  it("shows a player here once per person, and takes them away with their last stream", async () => {
    const { closeStream, showHere } = await load();
    const watcher = await screen();
    const phone = await screen();
    const laptop = await screen();
    showHere("room-1", phone.id, DANA);
    showHere("room-1", laptop.id, DANA);
    expect(watcher.events.at(-1)).toEqual({ type: "presence", peers: [DANA] });

    closeStream("room-1", phone.id);
    expect(watcher.events.at(-1)).toEqual({ type: "presence", peers: [DANA] });
    closeStream("room-1", laptop.id);
    expect(watcher.events.at(-1)).toEqual({ type: "presence", peers: [] });
  });

  it("sends typing and the rain to the others, never back to the sender", async () => {
    const { rainEmoji, showHere, signalTyping } = await load();
    const sender = await screen();
    const other = await screen();
    expect(signalTyping("room-1", sender.id, true)).toBe("not_here");
    showHere("room-1", sender.id, DANA);
    const before = sender.events.length;

    expect(signalTyping("room-1", sender.id, true)).toBe("sent");
    expect(rainEmoji("room-1", sender.id, "🎉")).toBe("sent");
    expect(other.events.slice(-2)).toEqual([
      { type: "typing", peer: DANA, isTyping: true },
      { type: "emoji", emoji: "🎉" },
    ]);
    expect(sender.events).toHaveLength(before);
  });

  it("refuses a closed stream, and a stream past its signals for the second", async () => {
    const { closeStream, rainEmoji } = await load();
    const sender = await screen();
    for (let sent = 0; sent < 12; sent++) expect(rainEmoji("room-1", sender.id, "👏")).toBe("sent");
    expect(rainEmoji("room-1", sender.id, "👏")).toBe("throttled");
    closeStream("room-1", sender.id);
    expect(rainEmoji("room-1", sender.id, "👏")).toBe("no_stream");
  });

  it("closes a stream whose browser has gone, and stops at a full room", async () => {
    const { announce, hasStream, isFull, MAX_STREAMS_PER_ROOM, openStream } = await load();
    let gone = false;
    const id = openStream("room-1", () => {
      if (gone) throw new Error("closed");
    })!;
    gone = true;
    announce("room-1", "wall_messages");
    expect(hasStream("room-1", id)).toBe(false);

    for (let open = 0; open < MAX_STREAMS_PER_ROOM; open++) openStream("room-1", () => {});
    expect(isFull("room-1")).toBe(true);
    expect(openStream("room-1", () => {})).toBeNull();
  });
});
