import { NextResponse } from "next/server";
import { API_ERROR_CODES } from "@/core/api/api-error";
import { type RecordsDto, SubmitScoreInputSchema } from "@/shared/api/records.dto";
import { apiError, handlingApiErrors } from "@/server/api/error-response.server";
import { RATE_BUDGETS, requireWithinLimit } from "@/server/api/rate-limit.server";
import { requireCaller } from "@/server/auth/session";
import { isPlayer } from "@/server/db/players.repo";
import { findRoomBySlug } from "@/server/db/rooms.repo";
import { insertScore, listBestScores } from "@/server/db/scores.repo";
import { announce } from "@/server/live/room-bus";
import { ROOM_TABLES } from "@/shared/api/live.dto";

const ROUTE = "/api/rooms/[slug]/scores";
type Context = RouteContext<"/api/rooms/[slug]/scores">;

// The room's records need no session: scores are public to the database's anonymous role.
export const GET = handlingApiErrors(ROUTE, async (_request: Request, { params }: Context) => {
  const room = await findRoomBySlug((await params).slug);
  if (!room) return apiError(API_ERROR_CODES.not_found, { route: ROUTE });

  const records = await listBestScores(room.id);
  const body: RecordsDto = {
    records: records.map((r) => ({
      game: r.game,
      user_id: r.userId,
      display_name: r.displayName,
      score: r.score,
    })),
  };
  return NextResponse.json(body, { headers: { "cache-control": "no-store" } });
});

// A finished game's score. Players only (`forbidden`); a score its game can't make is
// `invalid_input`; once the host has left, the records are final (`games_closed`). Twenty a
// minute (`rate_limited`).
export const POST = handlingApiErrors(ROUTE, async (request: Request, { params }: Context) => {
  const caller = await requireCaller(request);
  await requireWithinLimit(RATE_BUDGETS.score, caller.userId);
  const parsed = SubmitScoreInputSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return apiError(API_ERROR_CODES.invalid_input, { route: ROUTE, field: "score" });

  const room = await findRoomBySlug((await params).slug);
  if (!room) return apiError(API_ERROR_CODES.not_found, { route: ROUTE });
  if (!(await isPlayer(room.id, caller.userId)))
    return apiError(API_ERROR_CODES.forbidden, { route: ROUTE });

  await insertScore(room.id, caller.userId, parsed.data.game, parsed.data.score);
  announce(room.id, ROOM_TABLES.scores);
  return new NextResponse(null, { status: 204 });
});
