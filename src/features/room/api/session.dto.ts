import { z } from "zod";

// /api/me/session: which user this browser is signed in as. GET only reads; POST signs a browser
// with no session in as a new user (or answers the one it has); DELETE signs it out here.
export const SessionDtoSchema = z.object({
  user_id: z.string().nullable(),
});

export type SessionDto = z.infer<typeof SessionDtoSchema>;

/** POST /api/me/sign-in: come in as the player `userId`, on another device, with their code. */
export const SignInWithCodeInputSchema = z.object({
  userId: z.uuid(),
  code: z.string().trim().min(1).max(12),
});

export type SignInWithCodeInput = z.infer<typeof SignInWithCodeInputSchema>;
