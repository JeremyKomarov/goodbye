import { z } from "zod";

// /api/me/session: which user this browser is signed in as. GET only reads; POST signs a browser
// with no session in as a new user (or answers the one it has); DELETE signs it out here.
export const SessionDtoSchema = z.object({
  user_id: z.string().nullable(),
});

export type SessionDto = z.infer<typeof SessionDtoSchema>;
