import "server-only";
import { randomBytes } from "node:crypto";
import type { NextResponse } from "next/server";
import { API_ERROR_CODES, ApiError } from "@/core/api/api-error";
import { createSession, userIdForSession } from "@/server/db/users.repo";
import { hashToken } from "./admin-token";

// Who is calling: the session cookie the app issued (`POST /api/me/session`), checked against
// `sessions` on every handler that acts as someone, before the body is read (03-DATA.md §1).
// The cookie is httpOnly, so no script on the page can read it, and SameSite=Lax, so another
// site's form can't post with it; a write from another origin is refused besides.

export const SESSION_COOKIE = "goodbye_session";
/** About as long as a browser keeps a cookie: Chrome caps an expiry at 400 days. */
const SESSION_MAX_AGE = 400 * 24 * 60 * 60;
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export interface Caller {
  userId: string;
  /** The SHA-256 of this browser's cookie — the session's key in `sessions`. */
  sessionHash: string;
}

/** The session cookie's value in the request, or null when there is none. */
export function sessionToken(request: Request): string | null {
  for (const pair of (request.headers.get("cookie") ?? "").split(";")) {
    const at = pair.indexOf("=");
    if (at > 0 && pair.slice(0, at).trim() === SESSION_COOKIE) return pair.slice(at + 1).trim() || null;
  }
  return null;
}

/**
 * Whether a write comes from this site's own pages: its `Origin` names the host it was sent to.
 * A request without one (a server, a test) carries no browser's cookie by accident, so it passes.
 */
export function isSameOrigin(request: Request): boolean {
  if (SAFE_METHODS.has(request.method)) return true;
  const origin = request.headers.get("origin");
  if (!origin) return true;
  const host =
    request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? new URL(request.url).host;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

/** Who is calling, or null for a browser with no session — or one that has ended. */
export async function currentCaller(request: Request): Promise<Caller | null> {
  const token = sessionToken(request);
  if (!token) return null;
  const sessionHash = hashToken(token);
  const userId = await userIdForSession(sessionHash);
  return userId ? { userId, sessionHash } : null;
}

/** Who is calling. `forbidden` for a write from another origin; `unauthorized` with no session. */
export async function requireCaller(request: Request): Promise<Caller> {
  if (!isSameOrigin(request)) throw new ApiError(API_ERROR_CODES.forbidden, 403);
  const caller = await currentCaller(request);
  if (!caller) throw new ApiError(API_ERROR_CODES.unauthorized, 401);
  return caller;
}

/** Starts a session for `userId` and returns its cookie's value — never stored as it is. */
export async function startSession(userId: string): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await createSession(userId, hashToken(token));
  return token;
}

const cookieOptions = (maxAge: number) => ({
  httpOnly: true,
  sameSite: "lax" as const,
  // http://localhost in development and the end-to-end run; https everywhere it is deployed.
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge,
});

/** Signs the browser in: the response sets the session cookie. */
export function withSessionCookie(response: NextResponse, token: string): NextResponse {
  response.cookies.set(SESSION_COOKIE, token, cookieOptions(SESSION_MAX_AGE));
  return response;
}

/** Signs the browser out here: the response clears the session cookie. */
export function withoutSessionCookie(response: NextResponse): NextResponse {
  response.cookies.set(SESSION_COOKIE, "", cookieOptions(0));
  return response;
}
