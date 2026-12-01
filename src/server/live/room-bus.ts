import "server-only";
import { randomBytes } from "node:crypto";
import {
  LIVE_EVENTS, type LiveEvent, type LivePeer, type RoomTable,
} from "@/shared/api/live.dto";

// Every screen open on a room holds one stream from this process, and what happens in the room is
// sent down each of them from here. In memory: the app runs as one Node process on Hostinger
// (docs/DECISIONS.md #19), so every writer and every reader of a room meet in this map. Kept on
// `globalThis` so the route modules, however the bundler splits them, share the one map.

interface Stream {
  send: (event: LiveEvent) => void;
  /** The player this screen shows as here, once it has said so. */
  peer: LivePeer | null;
  /** When its recent signals were sent, for the throttle. */
  recent: number[];
}

type Rooms = Map<string, Map<string, Stream>>;

const KEY = Symbol.for("goodbye.room-bus");
const scope = globalThis as typeof globalThis & { [KEY]?: Rooms };
const rooms: Rooms = (scope[KEY] ??= new Map());

/** How many screens one room may hold open at once. */
export const MAX_STREAMS_PER_ROOM = 300;
// A screen's typing and emoji signals: this many in a second, then refused. A thumb drumming on
// the rain button is well inside it.
const SIGNALS_PER_SECOND = 12;

/**
 * Opens a stream on the room; its id, or null when the room is full. Events go to `send` until
 * `closeStream`. `send` may throw once the browser has gone; the stream is then closed.
 */
export function openStream(roomId: string, send: (event: LiveEvent) => void): string | null {
  const streams = rooms.get(roomId) ?? new Map<string, Stream>();
  if (streams.size >= MAX_STREAMS_PER_ROOM) return null;
  const id = randomBytes(18).toString("base64url");
  streams.set(id, { send, peer: null, recent: [] });
  rooms.set(roomId, streams);
  deliver(roomId, id, { type: LIVE_EVENTS.hello, stream: id });
  deliver(roomId, id, { type: LIVE_EVENTS.presence, peers: peersOf(streams) });
  return id;
}

/** How many rooms have a stream open in this process, and how many streams in all (`/api/health`). */
export function liveCounts(): { rooms: number; streams: number } {
  let streams = 0;
  for (const room of rooms.values()) streams += room.size;
  return { rooms: rooms.size, streams };
}

/** Whether the room has no place left for another stream. */
export function isFull(roomId: string): boolean {
  return (rooms.get(roomId)?.size ?? 0) >= MAX_STREAMS_PER_ROOM;
}

/** Closes a stream; if it showed someone as here, everyone else sees them go. */
export function closeStream(roomId: string, streamId: string): void {
  const streams = rooms.get(roomId);
  const stream = streams?.get(streamId);
  if (!streams || !stream) return;
  streams.delete(streamId);
  if (streams.size === 0) rooms.delete(roomId);
  else if (stream.peer) broadcast(roomId, { type: LIVE_EVENTS.presence, peers: peersOf(streams) });
}

/** Tells every screen on the room that `table` changed there. */
export function announce(roomId: string, table: RoomTable): void {
  broadcast(roomId, { type: LIVE_EVENTS.change, table });
}

/** Whether the stream is open on the room. */
export function hasStream(roomId: string, streamId: string): boolean {
  return rooms.get(roomId)?.has(streamId) ?? false;
}

/** Shows the stream's player as here under `peer`, or, with null, takes them away. */
export function showHere(roomId: string, streamId: string, peer: LivePeer | null): void {
  const streams = rooms.get(roomId);
  const stream = streams?.get(streamId);
  if (!streams || !stream) return;
  stream.peer = peer;
  broadcast(roomId, { type: LIVE_EVENTS.presence, peers: peersOf(streams) });
}

/** The answers to a typing or emoji signal. */
export const SIGNAL_RESULTS = {
  sent: "sent",
  /** The stream is not open here — closed, or opened before a restart. */
  noStream: "no_stream",
  /** Typing from a stream that shows nobody as here. */
  notHere: "not_here",
  throttled: "throttled",
} as const;

export type SignalResult = (typeof SIGNAL_RESULTS)[keyof typeof SIGNAL_RESULTS];

/** Shows the stream's player as typing, or as stopped, on every other screen. */
export function signalTyping(roomId: string, streamId: string, isTyping: boolean): SignalResult {
  return signal(roomId, streamId, true, (peer) => ({
    type: LIVE_EVENTS.typing,
    peer: peer!,
    isTyping,
  }));
}

/** Rains `emoji` on every other screen in the room. */
export function rainEmoji(roomId: string, streamId: string, emoji: string): SignalResult {
  return signal(roomId, streamId, false, () => ({ type: LIVE_EVENTS.emoji, emoji }));
}

function signal(
  roomId: string,
  streamId: string,
  needsPeer: boolean,
  event: (peer: LivePeer | null) => LiveEvent,
): SignalResult {
  const stream = rooms.get(roomId)?.get(streamId);
  if (!stream) return SIGNAL_RESULTS.noStream;
  if (needsPeer && !stream.peer) return SIGNAL_RESULTS.notHere;
  const now = Date.now();
  stream.recent = stream.recent.filter((at) => at > now - 1000);
  if (stream.recent.length >= SIGNALS_PER_SECOND) return SIGNAL_RESULTS.throttled;
  stream.recent.push(now);
  broadcast(roomId, event(stream.peer), streamId);
  return SIGNAL_RESULTS.sent;
}

/** One entry per person, however many screens they have open. */
function peersOf(streams: Map<string, Stream>): LivePeer[] {
  const peers = new Map<string, LivePeer>();
  for (const { peer } of streams.values()) if (peer) peers.set(peer.userId, peer);
  return [...peers.values()];
}

function broadcast(roomId: string, event: LiveEvent, exceptStreamId?: string): void {
  for (const streamId of [...(rooms.get(roomId)?.keys() ?? [])])
    if (streamId !== exceptStreamId) deliver(roomId, streamId, event);
}

function deliver(roomId: string, streamId: string, event: LiveEvent): void {
  const stream = rooms.get(roomId)?.get(streamId);
  try {
    stream?.send(event);
  } catch {
    // The browser went without the stream noticing yet.
    closeStream(roomId, streamId);
  }
}
