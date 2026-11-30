import { useMutation } from "@tanstack/react-query";
import { fetchLoginCode } from "@/features/room/api/login-code.api";
import { saveLoginCode } from "@/shared/utils/loginCodes";

/**
 * This player's code for another device: made on first ask, or anew with `fresh`. A new code ends
 * the player's other sessions on the server; this browser stays signed in. The code is kept on the
 * device, so the sheet can show it again. Invalidates nothing: who this browser is has not changed.
 */
export function useLoginCode(userId: string | undefined) {
  return useMutation({
    mutationFn: (fresh: boolean) => {
      if (!userId) throw new Error("useLoginCode: no player yet");
      return keepCode(userId, fresh);
    },
  });
}

/** Asks for the code and keeps it on the device. */
export async function keepCode(
  userId: string,
  fresh: boolean,
  steps = { fetchLoginCode, saveLoginCode },
): Promise<string> {
  const { code } = await steps.fetchLoginCode({ fresh });
  steps.saveLoginCode(userId, code);
  return code;
}
