import { API_ENDPOINTS } from "@/core/constants/api-endpoints.const";
import { toApiError } from "@/core/api/api-error";
import { SessionDtoSchema, SignInWithCodeInputSchema } from "./session.dto";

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
