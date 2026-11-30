import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { customAlphabet } from "nanoid";
import { LOGIN_CODE_ALPHABET, LOGIN_CODE_LENGTH, normalizeLoginCode } from "@/core/constants/login.const";

/** A fresh login code. */
export const newLoginCode = customAlphabet(LOGIN_CODE_ALPHABET, LOGIN_CODE_LENGTH);

const digest = (value: string) => createHash("sha256").update(value).digest();

/** Whether what was typed is the saved code, however it was spaced or cased. Constant-time. */
export function loginCodeMatches(typed: string, saved: string): boolean {
  return timingSafeEqual(digest(normalizeLoginCode(typed)), digest(saved));
}
