import "server-only";
import { unstable_rethrow } from "next/navigation";
import { NextResponse } from "next/server";
import {
  API_ERROR_CODES,
  API_ERROR_STATUS,
  ApiError,
  type ApiErrorBody,
  type ApiErrorCode,
} from "@/core/api/api-error";
import { logError, logInfo } from "@/server/log";

interface ApiErrorOptions {
  route: string;
  field?: string;
}

/** A failure response: the code, and the status that code answers with (03-DATA.md §2). */
export function apiError(code: ApiErrorCode, { field }: ApiErrorOptions) {
  const body: ApiErrorBody = { error: { code, ...(field ? { field } : {}) } };
  return NextResponse.json(body, { status: API_ERROR_STATUS[code] });
}

/**
 * What an API answer says about caching when its handler says nothing: it is this caller's, for
 * now, and no cache — Hostinger's CDN included — keeps it. Next sets `no-store` on some dynamic
 * answers and not others (`GET /api/me/session` went out with none), and on no error at all, so
 * it is set here rather than trusted. A handler that sets its own, as a link preview may, keeps it.
 */
export const PRIVATE_ANSWER = "private, no-store";

function privateUnlessSaid(response: Response): Response {
  if (!response.headers.has("cache-control")) response.headers.set("cache-control", PRIVATE_ANSWER);
  return response;
}

/** An answer slower than this is logged (plan 36.3). A live stream answers at once; only its body stays open. */
export const SLOW_ANSWER_MS = 2_000;

/** One line for a 5xx, or for an answer slower than `SLOW_ANSWER_MS`: status, method, route, time. */
function logAnswer(route: string, method: string, status: number, ms: number) {
  if (status >= 500) logError("api", status, method, route, `${ms}ms`);
  else if (ms > SLOW_ANSWER_MS) logInfo("api slow", status, method, route, `${ms}ms`);
}

/**
 * Wraps a handler so a thrown ApiError keeps its code and anything else becomes `internal`, and
 * every answer without its own `Cache-Control` is `PRIVATE_ANSWER`. A 5xx or a slow answer is a
 * line in the log, by the route's pattern — never its slug. Next's own errors are thrown on to
 * Next, unlogged: `connection()`'s rejection when a build's prerender ends, `notFound()`,
 * `redirect()` (plan 43).
 */
export function handlingApiErrors<Args extends unknown[]>(
  route: string,
  handler: (...args: Args) => Promise<Response>,
) {
  return async (...args: Args): Promise<Response> => {
    const started = Date.now();
    const method = args[0] instanceof Request ? args[0].method : "-";
    const response = await answer(route, handler, args);
    logAnswer(route, method, response.status, Date.now() - started);
    return response;
  };
}

async function answer<Args extends unknown[]>(
  route: string,
  handler: (...args: Args) => Promise<Response>,
  args: Args,
): Promise<Response> {
  try {
    return privateUnlessSaid(await handler(...args));
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof ApiError)
      return privateUnlessSaid(apiError(error.code, { route, field: error.field }));
    logError(`api ${route}`, error);
    return privateUnlessSaid(apiError(API_ERROR_CODES.internal, { route }));
  }
}
