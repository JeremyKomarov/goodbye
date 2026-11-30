import { NextResponse } from "next/server";
import { API_ERROR_CODES, ApiError } from "@/core/api/api-error";
import { SignInWithCodeInputSchema, type SessionDto } from "@/features/room/api/session.dto";
import { apiError, handlingApiErrors } from "@/server/api/error-response.server";
import { callerIp, RATE_BUDGETS, requireWithinLimit } from "@/server/api/rate-limit.server";
import { loginCodeMatches } from "@/server/auth/login-code";
import {
  currentCaller, isSameOrigin, startSession, withSessionCookie,
} from "@/server/auth/session";
import { findLoginCode } from "@/server/db/login-codes.repo";
import { deleteSession } from "@/server/db/users.repo";

const ROUTE = "/api/me/sign-in";

// Comes in as a player — the same one on another device — with their login code. A browser
// signed in as someone else stops being them here. A wrong code is `wrong_login_code`; past
// either budget, `too_many_attempts`.
export const POST = handlingApiErrors(ROUTE, async (request: Request) => {
  if (!isSameOrigin(request)) throw new ApiError(API_ERROR_CODES.forbidden, 403);
  await requireWithinLimit(RATE_BUDGETS.signInByIp, callerIp(request), API_ERROR_CODES.too_many_attempts);
  const parsed = SignInWithCodeInputSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return apiError(API_ERROR_CODES.invalid_input, { route: ROUTE, field: "code" });

  const { userId, code } = parsed.data;
  await requireWithinLimit(RATE_BUDGETS.signInAsUser, userId, API_ERROR_CODES.too_many_attempts);
  const saved = await findLoginCode(userId);
  if (!saved || !loginCodeMatches(code, saved))
    throw new ApiError(API_ERROR_CODES.wrong_login_code, 401);

  const previous = await currentCaller(request);
  if (previous) await deleteSession(previous.sessionHash);
  const token = await startSession(userId);
  return withSessionCookie(NextResponse.json({ user_id: userId } satisfies SessionDto), token);
});
