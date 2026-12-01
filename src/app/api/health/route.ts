import { connection, NextResponse } from "next/server";
import { handlingApiErrors } from "@/server/api/error-response.server";
import { healthReport } from "@/server/api/health.server";

const ROUTE = "/api/health";

// Whether this process and its database are up, and which commit it runs: for the uptime check
// (plan 36.4) and the runbook. Nothing of the database's host, user or password, nor of any room.
// Answered at request time, never prerendered (`connection()`), and never cached (`no-store`).
export const GET = handlingApiErrors(ROUTE, async () => {
  await connection();
  return NextResponse.json(await healthReport());
});

// An uptime check may ask with HEAD: the same answer, without the body.
export const HEAD = GET;
