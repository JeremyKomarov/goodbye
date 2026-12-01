import "server-only";
import { isIPv4, isIPv6 } from "node:net";
import { API_ERROR_CODES, ApiError, type ApiErrorCode } from "@/core/api/api-error";
import { hitRateLimit } from "@/server/db/rate-limits.repo";

// The write routes' budgets are counted in MySQL (docs/DECISIONS.md #15): by the caller's
// session where there is one, by IP where there isn't. A limiter that can't reach the database
// throws `upstream_failed` from the repo — it never lets the write through.

export interface RateBudget {
  /** The name the counts are kept under, one per route and action. */
  name: string;
  windowSeconds: number;
  max: number;
}

const MINUTE = 60;
const HOUR = 3600;

/** Each write route's budget. Opening a room and starting a session are by IP; the rest by session. */
export const RATE_BUDGETS = {
  createRoom: { name: "create-room", windowSeconds: HOUR, max: 5 },
  // New browsers from one address, as many an hour as the original's anonymous sign-ins allowed.
  session: { name: "session", windowSeconds: HOUR, max: 30 },
  wallPost: { name: "wall-post", windowSeconds: 10 * MINUTE, max: 30 },
  reaction: { name: "reaction", windowSeconds: MINUTE, max: 60 },
  vote: { name: "vote", windowSeconds: MINUTE, max: 60 },
  score: { name: "score", windowSeconds: MINUTE, max: 20 },
  loginCode: { name: "login-code", windowSeconds: HOUR, max: 5 },
  // Signing in with a code: by IP, and by the player signed in as, so a code can't be guessed
  // from many addresses either. Refused as `too_many_attempts`, which the gate reads out.
  signInByIp: { name: "sign-in-ip", windowSeconds: HOUR, max: 30 },
  signInAsUser: { name: "sign-in-user", windowSeconds: 15 * MINUTE, max: 10 },
} as const satisfies Record<string, RateBudget>;

/**
 * The caller's address as a budget key, as Hostinger's CDN saw it: `x-real-ip`, which it sets, or
 * else the entry it appends last to `x-forwarded-for`. The entries before it are whatever the
 * client sent, and the client's to choose (docs/DECISIONS.md #22). Next only fills the header in
 * when it is missing. An IPv6 address counts by its /64 (`addressKey`, docs/DECISIONS.md #24).
 */
export function callerIp(request: Request): string {
  const real = request.headers.get("x-real-ip")?.trim();
  const forwarded = request.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim();
  const address = real || forwarded;
  return address ? addressKey(address) : "unknown";
}

/**
 * The budget key for an address. IPv4 as it is. IPv6 by its /64 — the block a network hands one
 * home or one phone, which holds 2^64 addresses — so a caller cycling through its block is one
 * caller (docs/DECISIONS.md #24). An IPv4 address written as IPv6 (`::ffff:1.2.3.4`) is that IPv4
 * address. Anything else, as the end-to-end run's made-up addresses, is kept as it is.
 */
export function addressKey(address: string): string {
  const bare = address.replace(/%.*$/, "");
  if (!isIPv6(bare)) return address;
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(bare)?.[1];
  if (mapped && isIPv4(mapped)) return mapped;
  const [head, tail] = bare.toLowerCase().split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  // A dotted IPv4 tail fills two groups. It sits in the last 64 bits, which are dropped anyway.
  const tailGroups = right.length + (right.at(-1)?.includes(".") ? 1 : 0);
  const groups =
    tail === undefined ? left : [...left, ...Array(8 - left.length - tailGroups).fill("0"), ...right];
  const prefix = groups.slice(0, 4).map((group) => group.replace(/^0+(?=.)/, ""));
  return `${prefix.join(":")}::/64`;
}

/**
 * Takes one hit on `who` against `budget`. Throws `refusal` — `rate_limited` unless the route
 * reads another — once the budget is spent.
 */
export async function requireWithinLimit(
  budget: RateBudget,
  who: string,
  refusal: ApiErrorCode = API_ERROR_CODES.rate_limited,
): Promise<void> {
  const within = await hitRateLimit(`${budget.name}:${who}`, budget.windowSeconds, budget.max);
  if (!within) throw new ApiError(refusal, 429);
}
