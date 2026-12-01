import { execFileSync } from "node:child_process";
import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/core/i18n/request.ts");

const isDev = process.env.NODE_ENV === "development";

/**
 * The commit this build is of, read once, at build time (plan 36.1): `BUILD_SHA` if the builder
 * sets it, else the checkout's own `HEAD` — Hostinger builds from a git clone, as CI does. Never a
 * reason to fail a build: without either it is `unknown`.
 */
function commitSha(): string {
  const given = process.env.BUILD_SHA?.trim();
  if (given) return given;
  try {
    const head = execFileSync("git", ["rev-parse", "HEAD"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    return /^[0-9a-f]{40}$/.test(head) ? head : "unknown";
  } catch {
    return "unknown";
  }
}
// No nonces: Cache Components prerender a static shell, which can't carry one, so inline scripts
// are allowed and everything else is held to this origin (docs/DECISIONS.md #16).
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  // Every read, write and live stream is this origin's own (docs/DECISIONS.md #19).
  "connect-src 'self'",
  "frame-src 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(isDev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

// Hostinger's CDN sends no HSTS (checked live, plan 35.2), though it redirects http to https. Two
// years, and no `includeSubDomains`: the site may move to a domain of the owner's whose other
// subdomains this app doesn't know about. Over http (`next dev`, e2e) a browser ignores it anyway.
const hsts = { key: "Strict-Transport-Security", value: "max-age=63072000" };

const notIndexed = { key: "X-Robots-Tag", value: "noindex, nofollow" };

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  ...(isDev ? [] : [hsts]),
  { key: "Referrer-Policy", value: "no-referrer" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  },
];

const nextConfig: NextConfig = {
  // Written into the build where `process.env.BUILD_SHA` is read: `core/config/build.ts` alone.
  env: { BUILD_SHA: commitSha() },
  cacheComponents: true,
  partialPrefetching: true,
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // A room's pages, and every API answer — a room's preview image among them — stay out of
      // search engines; a link preview still fetches them (plan 35.3).
      { source: "/r/:path*", headers: [notIndexed] },
      { source: "/api/:path*", headers: [notIndexed] },
    ];
  },
};

export default withNextIntl(nextConfig);
