import { API_ENDPOINTS } from "@/core/constants/api-endpoints.const";
import {
  LIVE_EVENTS, LIVE_PING, LIVE_SIGNALS, LiveEventSchema, ROOM_TABLES, type LivePeer, type RoomTable,
} from "./live.dto";

// A room's screen on the room's live stream: `GET /api/rooms/[slug]/live` as an EventSource, and
// its own signals by POST to the same URL. It reports *that* a table changed, never what: the
// caller invalidates its queries and reads the room again (docs/DECISIONS.md #2, #19).

export interface RoomChannelHandlers {
  /** A table changed — also fired for every table each time the stream connects. */
  onChange: (table: RoomTable) => void;
  /** Who is here now, once per change in presence. */
  onPresence: (peers: LivePeer[]) => void;
  onTyping: (peer: LivePeer, isTyping: boolean) => void;
  onEmoji: (emoji: string) => void;
}

/** What a screen can send on the room's stream. Nothing sent here is stored anywhere. */
export interface RoomChannel {
  /** Shows this browser's player as here, under their name in the room; false takes them away. */
  track: (isHere: boolean) => void;
  sendTyping: (isTyping: boolean) => void;
  sendEmoji: (emoji: string) => void;
  unsubscribe: () => void;
}

// The server pings every 20s; this long without one, the connection is taken for dead.
const SILENCE_MS = 50_000;
// After a refused or dead stream, the wait before the next try, doubling up to the last.
const RETRY_MS = [2000, 5000, 15_000, 30_000, 60_000];

const parseJson = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

/**
 * Joins one room's stream: table changes (which the caller turns into invalidations), presence,
 * typing and the emoji rain. Reconnects by itself, and every connection re-reads everything.
 */
export function joinRoomChannel(slug: string, handlers: RoomChannelHandlers): RoomChannel {
  const url = API_ENDPOINTS.rooms.live(slug);
  let source: EventSource | null = null;
  let stream: string | null = null;
  let isHere = false;
  let active = true;
  let failures = 0;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let watchdog: ReturnType<typeof setTimeout> | undefined;

  const signal = (body: Record<string, unknown>) => {
    if (!stream) return;
    void fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...body, stream }),
    })
      // The server no longer knows this stream (it restarted): connect again, which re-sends.
      .then((response) => response.status === 404 && reconnect())
      // A signal is the moment only; one lost on a bad connection is not sent again.
      .catch(() => {});
  };

  const heard = () => {
    clearTimeout(watchdog);
    watchdog = setTimeout(reconnect, SILENCE_MS);
  };

  function connect() {
    if (!active) return;
    const next = new EventSource(url);
    source = next;
    heard();
    next.addEventListener(LIVE_PING, heard);
    next.onmessage = (message) => {
      heard();
      const parsed = LiveEventSchema.safeParse(parseJson(message.data));
      if (!parsed.success) return;
      const event = parsed.data;
      if (event.type === LIVE_EVENTS.hello) {
        failures = 0;
        stream = event.stream;
        // Connected (or back after a drop): whatever changed meanwhile is read once, everywhere.
        for (const table of Object.values(ROOM_TABLES)) handlers.onChange(table);
        if (isHere) signal({ kind: LIVE_SIGNALS.here, isHere });
      } else if (event.type === LIVE_EVENTS.change) handlers.onChange(event.table);
      else if (event.type === LIVE_EVENTS.presence) handlers.onPresence(event.peers);
      else if (event.type === LIVE_EVENTS.typing) handlers.onTyping(event.peer, event.isTyping);
      else handlers.onEmoji(event.emoji);
    };
    next.onerror = () => {
      stream = null;
      // A dropped connection the browser retries itself; a refused one (an unknown room, a full
      // one, the server down) it gives up on, so it is tried again here, less and less often.
      if (next.readyState === EventSource.CLOSED) reconnect();
    };
  }

  function reconnect() {
    source?.close();
    source = null;
    stream = null;
    clearTimeout(watchdog);
    clearTimeout(retry);
    retry = setTimeout(connect, RETRY_MS[Math.min(failures++, RETRY_MS.length - 1)]);
  }

  // A phone that slept has often lost the stream without an error; waking up checks it.
  const onVisible = () => {
    if (document.visibilityState === "visible" && source?.readyState === EventSource.CLOSED)
      reconnect();
  };
  document.addEventListener("visibilitychange", onVisible);
  connect();

  return {
    track: (here) => {
      isHere = here;
      signal({ kind: LIVE_SIGNALS.here, isHere: here });
    },
    sendTyping: (isTyping) => signal({ kind: LIVE_SIGNALS.typing, isTyping }),
    sendEmoji: (emoji) => signal({ kind: LIVE_SIGNALS.emoji, emoji }),
    unsubscribe: () => {
      active = false;
      clearTimeout(retry);
      clearTimeout(watchdog);
      document.removeEventListener("visibilitychange", onVisible);
      source?.close();
    },
  };
}
