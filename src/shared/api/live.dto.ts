import { z } from "zod";

// The room's live stream: GET /api/rooms/[slug]/live, as server-sent events, one JSON `LiveEvent`
// per message; and POST to the same URL, a `LiveSignalInput` a screen sends on it. It reports
// *that* a table changed, never what: the screen re-reads through its handler. Presence, typing
// and the emoji rain are the moment only, never stored (docs/DECISIONS.md #8).

/** What changed: the room row, who is in it, who hosts it, a vote, the wall, or a score. */
export const ROOM_TABLES = {
  rooms: "rooms",
  players: "players",
  hosts: "room_hosts",
  votes: "votes",
  wallMessages: "wall_messages",
  wallReactions: "wall_reactions",
  scores: "scores",
} as const;

export type RoomTable = (typeof ROOM_TABLES)[keyof typeof ROOM_TABLES];

const RoomTableSchema = z.enum(Object.values(ROOM_TABLES) as [RoomTable, ...RoomTable[]]);

/** Someone in the room, as the stream carries them: their user id and their name there. */
export const LivePeerSchema = z.object({ userId: z.string(), name: z.string() });
export type LivePeer = z.infer<typeof LivePeerSchema>;

/** One emoji — a pictograph, with its joiners, variation selectors and skin tones. */
const EmojiSchema = z
  .string()
  .max(16)
  .regex(/^\p{Extended_Pictographic}[\p{Extended_Pictographic}\p{Emoji_Modifier}‍️]*$/u);

/** The id a stream is given in its `hello`, which every signal on it names. */
const StreamIdSchema = z.string().min(16).max(64);

export const LIVE_EVENTS = {
  /** First on every connection, a reconnect included: re-read everything. */
  hello: "hello",
  change: "change",
  presence: "presence",
  typing: "typing",
  emoji: "emoji",
} as const;

export const LiveEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal(LIVE_EVENTS.hello), stream: StreamIdSchema }),
  z.object({ type: z.literal(LIVE_EVENTS.change), table: RoomTableSchema }),
  /** Who is here now, one entry per person however many screens they have open. */
  z.object({ type: z.literal(LIVE_EVENTS.presence), peers: z.array(LivePeerSchema) }),
  z.object({ type: z.literal(LIVE_EVENTS.typing), peer: LivePeerSchema, isTyping: z.boolean() }),
  z.object({ type: z.literal(LIVE_EVENTS.emoji), emoji: EmojiSchema }),
]);

export type LiveEvent = z.infer<typeof LiveEventSchema>;

/** The heartbeat's event name: an empty event, so a screen can tell a quiet stream from a dead one. */
export const LIVE_PING = "ping";

export const LIVE_SIGNALS = { here: "here", typing: "typing", emoji: "emoji" } as const;

export const LiveSignalInputSchema = z.discriminatedUnion("kind", [
  /** Shows the caller, a player, as here under their name in the room — or takes them away. */
  z.object({ kind: z.literal(LIVE_SIGNALS.here), stream: StreamIdSchema, isHere: z.boolean() }),
  /** Only from a stream shown as here. */
  z.object({ kind: z.literal(LIVE_SIGNALS.typing), stream: StreamIdSchema, isTyping: z.boolean() }),
  /** Rains on every other screen in the room. */
  z.object({ kind: z.literal(LIVE_SIGNALS.emoji), stream: StreamIdSchema, emoji: EmojiSchema }),
]);

export type LiveSignalInput = z.infer<typeof LiveSignalInputSchema>;
