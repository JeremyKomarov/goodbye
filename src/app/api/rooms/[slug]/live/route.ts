import { API_ERROR_CODES, ApiError } from "@/core/api/api-error";
import {
  LIVE_PING, LIVE_SIGNALS, LiveSignalInputSchema, type LiveEvent,
} from "@/shared/api/live.dto";
import { apiError, handlingApiErrors } from "@/server/api/error-response.server";
import { requireCaller } from "@/server/auth/session";
import { findPlayerName } from "@/server/db/players.repo";
import { findRoomBySlug } from "@/server/db/rooms.repo";
import {
  closeStream, hasStream, isFull, openStream, rainEmoji, showHere, SIGNAL_RESULTS, signalTyping,
  type SignalResult,
} from "@/server/live/room-bus";

const ROUTE = "/api/rooms/[slug]/live";

// Under a minute of silence, which a proxy would take for a dead connection.
const HEARTBEAT_MS = 20_000;
// Safari holds back the first kilobyte of a stream; a comment this long gets the hello through.
const PADDING = `:${" ".repeat(2048)}\n\n`;
// How long a browser waits before it reconnects, once the stream drops.
const RETRY_MS = 3000;

const SSE_HEADERS = {
  "content-type": "text/event-stream; charset=utf-8",
  // `no-transform` keeps the server's compression from holding events back.
  "cache-control": "no-cache, no-transform",
  // And this, a proxy's buffering (nginx's, and LiteSpeed's).
  "x-accel-buffering": "no",
};

// The room's live stream, server-sent events from the room's bus (server/live/room-bus.ts). Like
// the room itself, it needs no session: the link is the invitation. It answers `not_found` for an
// unknown room, and `rate_limited` for a room with no place for another screen.
export const GET = handlingApiErrors(
  ROUTE,
  async (request: Request, { params }: RouteContext<"/api/rooms/[slug]/live">) => {
    const room = await findRoomBySlug((await params).slug);
    if (!room) return apiError(API_ERROR_CODES.not_found, { route: ROUTE });
    if (isFull(room.id)) return apiError(API_ERROR_CODES.rate_limited, { route: ROUTE });

    const encoder = new TextEncoder();
    let streamId: string | null = null;
    let heartbeat: ReturnType<typeof setInterval> | undefined;
    const stop = () => {
      clearInterval(heartbeat);
      if (streamId) closeStream(room.id, streamId);
      streamId = null;
    };

    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        const write = (text: string) => controller.enqueue(encoder.encode(text));
        write(`${PADDING}retry: ${RETRY_MS}\n\n`);
        streamId = openStream(room.id, (event: LiveEvent) =>
          write(`data: ${JSON.stringify(event)}\n\n`),
        );
        if (!streamId) return controller.close();
        heartbeat = setInterval(() => {
          try {
            // With data: a browser drops an event whose data is empty.
            write(`event: ${LIVE_PING}\ndata: 1\n\n`);
          } catch {
            stop();
          }
        }, HEARTBEAT_MS);
        request.signal.addEventListener("abort", () => {
          stop();
          try {
            controller.close();
          } catch {
            // Already closed by the browser going.
          }
        });
      },
      cancel: stop,
    });

    return new Response(body, { headers: SSE_HEADERS });
  },
);

const REFUSALS: Record<Exclude<SignalResult, "sent">, ApiError> = {
  [SIGNAL_RESULTS.noStream]: new ApiError(API_ERROR_CODES.not_found, 404),
  [SIGNAL_RESULTS.notHere]: new ApiError(API_ERROR_CODES.forbidden, 403),
  [SIGNAL_RESULTS.throttled]: new ApiError(API_ERROR_CODES.rate_limited, 429),
};

const refuseUnlessSent = (result: SignalResult) => {
  if (result !== SIGNAL_RESULTS.sent) throw REFUSALS[result];
};

// What a screen sends on its stream: that its player is here (a player of the room, under their
// name there — never a name the body gives), that they are typing, or an emoji to rain. Each
// names the stream it came on: `not_found` once that stream has closed. Signals are throttled per
// stream, `rate_limited`.
export const POST = handlingApiErrors(
  ROUTE,
  async (request: Request, { params }: RouteContext<"/api/rooms/[slug]/live">) => {
    const caller = await requireCaller(request);
    const room = await findRoomBySlug((await params).slug);
    if (!room) return apiError(API_ERROR_CODES.not_found, { route: ROUTE });
    const parsed = LiveSignalInputSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return apiError(API_ERROR_CODES.invalid_input, { route: ROUTE });

    const signal = parsed.data;
    if (signal.kind === LIVE_SIGNALS.here) {
      if (!hasStream(room.id, signal.stream)) throw REFUSALS[SIGNAL_RESULTS.noStream];
      if (!signal.isHere) showHere(room.id, signal.stream, null);
      else {
        const name = await findPlayerName(room.id, caller.userId);
        if (name === null) throw new ApiError(API_ERROR_CODES.forbidden, 403);
        showHere(room.id, signal.stream, { userId: caller.userId, name });
      }
    } else if (signal.kind === LIVE_SIGNALS.typing) {
      refuseUnlessSent(signalTyping(room.id, signal.stream, signal.isTyping));
    } else {
      refuseUnlessSent(rainEmoji(room.id, signal.stream, signal.emoji));
    }
    return new Response(null, { status: 204 });
  },
);
