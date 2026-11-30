import type { MetadataRoute } from "next";

// Everything may be crawled, rooms included — on purpose. A room's link carries its group's names
// and goodbyes, so every room page says `noindex` (its layout's metadata and an `X-Robots-Tag` from
// next.config.ts), and a crawler has to fetch a page to read that. Disallowing `/r/` would hide the
// `noindex` and still let a search engine list the bare link (plan 35.3). On Hostinger's temporary
// `*.hostingersite.com` domain the CDN serves its own robots.txt in place of this one.
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/" } };
}
