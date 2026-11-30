import { useMutation, useQueryClient } from "@tanstack/react-query";
import { QUERY_KEYS } from "@/core/constants/query-keys.const";
import { endSession } from "@/features/room/api/session.api";

/**
 * "Not you?": forgets who this browser is — in every room, since the session is the browser's —
 * so the next person is asked for a name. Invalidates the session user.
 */
export function useSwitchUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: endSession,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: QUERY_KEYS.session.user }),
  });
}
