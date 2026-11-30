import { useQuery } from "@tanstack/react-query";
import { QUERY_KEYS } from "@/core/constants/query-keys.const";
import { fetchSessionUser } from "@/features/room/api/session.api";

/** This browser's user id, or null before it has joined any room. Read once, then invalidated. */
export function useSessionUser() {
  return useQuery({
    queryKey: QUERY_KEYS.session.user,
    queryFn: fetchSessionUser,
    staleTime: Infinity,
  });
}
