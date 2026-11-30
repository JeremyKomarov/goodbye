import { API_ENDPOINTS } from "@/core/constants/api-endpoints.const";
import { toApiError } from "@/core/api/api-error";
import { SessionDtoSchema, SignInWithCodeInputSchema } from "./session.dto";

// Who this browser is: a session cookie the server sets and checks, which no script here can read.
// Every other fetcher is same-origin, so the browser sends the cookie with it unasked.

/** This browser's user id, or null before it has ever joined a room. */
export async function fetchSessionUser(): Promise<string | null> {
  const response = await fetch(API_ENDPOINTS.me.session, { cache: "no-store" });
  if (!response.ok) throw await toApiError(response);
  return SessionDtoSchema.parse(await response.json()).user_id;
}

/** This browser's user id, signing it in as a new user first if it has no session yet. */
export async function startSession(): Promise<string> {
  const response = await fetch(API_ENDPOINTS.me.session, { method: "POST" });
  if (!response.ok) throw await toApiError(response);
  const { user_id: userId } = SessionDtoSchema.parse(await response.json());
  if (!userId) throw new Error("POST /api/me/session answered no user");
  return userId;
}

/** Forgets this browser's user here, in every room — "not you?". Other devices stay signed in. */
export async function endSession(): Promise<void> {
  const response = await fetch(API_ENDPOINTS.me.session, { method: "DELETE" });
  if (!response.ok) throw await toApiError(response);
}

/**
 * Signs this browser in as `userId` — the player on another device — with their login code. The
 * server sets the session cookie. Throws `wrong_login_code` or `too_many_attempts`.
 */
export async function signInWithCode(userId: string, code: string): Promise<void> {
  const response = await fetch(API_ENDPOINTS.me.signIn, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(SignInWithCodeInputSchema.parse({ userId, code })),
  });
  if (!response.ok) throw await toApiError(response);
  SessionDtoSchema.parse(await response.json());
}
