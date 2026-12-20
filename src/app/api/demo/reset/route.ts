// The nightly demo reset, called by Vercel's timer. No user is signed in, so it
// is guarded by a secret instead of a role: with /api/health, an exception to
// the role-check rule.
import { timingSafeEqual } from "node:crypto";
import { db } from "@/lib/db";
import { isDemo } from "@/lib/demo";
import { errorResponse } from "@/server/api";
import { resetDemo } from "@/server/seed";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

function secretMatches(header: string | null): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const given = Buffer.from(header ?? "");
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export async function GET(request: Request) {
  // Outside the demo the route does not exist.
  if (!isDemo()) return errorResponse(404, "NOT_FOUND", "Not found");
  if (!secretMatches(request.headers.get("authorization"))) {
    return errorResponse(401, "UNAUTHENTICATED", "Wrong secret");
  }
  if (!(await resetDemo(db))) {
    return errorResponse(409, "CONFLICT", "This database was not set up as a demo");
  }
  return Response.json({ ok: true });
}
