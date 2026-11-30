import "server-only";
import { NextResponse } from "next/server";
import {
  API_ERROR_CODES,
  API_ERROR_STATUS,
  ApiError,
  type ApiErrorBody,
  type ApiErrorCode,
} from "@/core/api/api-error";

interface ApiErrorOptions {
  route: string;
  field?: string;
}

/** A failure response: the code, and the status that code answers with (03-DATA.md §2). */
export function apiError(code: ApiErrorCode, { route, field }: ApiErrorOptions) {
  if (API_ERROR_STATUS[code] >= 500) console.error(`[${route}] ${code}`);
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

/**
 * Wraps a handler so a thrown ApiError keeps its code and anything else becomes `internal`, and
 * every answer without its own `Cache-Control` is `PRIVATE_ANSWER`.
 */
export function handlingApiErrors<Args extends unknown[]>(
  route: string,
  handler: (...args: Args) => Promise<Response>,
) {
  return async (...args: Args): Promise<Response> => {
    try {
      return privateUnlessSaid(await handler(...args));
    } catch (error) {
      if (error instanceof ApiError)
        return privateUnlessSaid(apiError(error.code, { route, field: error.field }));
      console.error(`[${route}]`, error);
      return privateUnlessSaid(apiError(API_ERROR_CODES.internal, { route }));
    }
  };
}
