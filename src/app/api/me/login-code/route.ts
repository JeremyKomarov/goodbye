import { NextResponse } from "next/server";
import { API_ERROR_CODES } from "@/core/api/api-error";
import { LoginCodeInputSchema, type LoginCodeDto } from "@/features/room/api/login-code.dto";
import { apiError, handlingApiErrors } from "@/server/api/error-response.server";
import { RATE_BUDGETS, requireWithinLimit } from "@/server/api/rate-limit.server";
import { newLoginCode } from "@/server/auth/login-code";
import { requireCaller } from "@/server/auth/session";
import { findLoginCode, saveLoginCode } from "@/server/db/login-codes.repo";
import { deleteOtherSessions } from "@/server/db/users.repo";

const ROUTE = "/api/me/login-code";

// The caller's code, per user rather than per room: one code brings a player back into every room
// they are in (`POST /api/me/sign-in`). A new code ends every other session the player has — a
// lost or shared code stops working everywhere — but not this browser's, which stays signed in.
// Making one is five an hour (`rate_limited`); showing the saved one is not counted.
export const POST = handlingApiErrors(ROUTE, async (request: Request) => {
  const caller = await requireCaller(request);
  const parsed = LoginCodeInputSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return apiError(API_ERROR_CODES.invalid_input, { route: ROUTE });

  if (!parsed.data.fresh) {
    const saved = await findLoginCode(caller.userId);
    if (saved) return NextResponse.json({ code: saved, created: false } satisfies LoginCodeDto);
  }

  await requireWithinLimit(RATE_BUDGETS.loginCode, caller.userId);
  const code = newLoginCode();
  await saveLoginCode(caller.userId, code);
  await deleteOtherSessions(caller.userId, caller.sessionHash);
  return NextResponse.json({ code, created: true } satisfies LoginCodeDto);
});
