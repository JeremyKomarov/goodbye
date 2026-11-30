import { NextResponse } from "next/server";
import { API_ERROR_CODES, ApiError } from "@/core/api/api-error";
import type { SessionDto } from "@/features/room/api/session.dto";
import { handlingApiErrors } from "@/server/api/error-response.server";
import { callerIp, RATE_BUDGETS, requireWithinLimit } from "@/server/api/rate-limit.server";
import {
  currentCaller, isSameOrigin, startSession, withoutSessionCookie, withSessionCookie,
} from "@/server/auth/session";
import { createUser, deleteSession } from "@/server/db/users.repo";

const ROUTE = "/api/me/session";

// Which user this browser is. Nothing here reads a body: a session is the cookie, or nothing.
export const GET = handlingApiErrors(ROUTE, async (request: Request) => {
  const caller = await currentCaller(request);
  return NextResponse.json({ user_id: caller?.userId ?? null } satisfies SessionDto);
});

// Signs a browser with no session in as a new user, on its first join; one that has a session is
// answered with it. New users are 30 an hour from one address (`rate_limited`).
export const POST = handlingApiErrors(ROUTE, async (request: Request) => {
  if (!isSameOrigin(request)) throw new ApiError(API_ERROR_CODES.forbidden, 403);
  const caller = await currentCaller(request);
  if (caller) return NextResponse.json({ user_id: caller.userId } satisfies SessionDto);

  await requireWithinLimit(RATE_BUDGETS.session, callerIp(request));
  const userId = await createUser();
  const token = await startSession(userId);
  return withSessionCookie(NextResponse.json({ user_id: userId } satisfies SessionDto), token);
});

// "Not you?": ends this browser's session, and only this one — other devices stay signed in.
export const DELETE = handlingApiErrors(ROUTE, async (request: Request) => {
  if (!isSameOrigin(request)) throw new ApiError(API_ERROR_CODES.forbidden, 403);
  const caller = await currentCaller(request);
  if (caller) await deleteSession(caller.sessionHash);
  return withoutSessionCookie(new NextResponse(null, { status: 204 }));
});
