import { NextResponse } from "next/server";
import { checkHealth } from "@/lib/health";

export const dynamic = "force-dynamic";

// Public on purpose (Docker health check, no login possible). It reveals only
// whether the app can reach its database, never any clinic or child data.
export async function GET() {
  const { ok } = await checkHealth();
  if (!ok) {
    return NextResponse.json(
      { error: { code: "DATABASE_UNAVAILABLE", message: "Database is not reachable" } },
      { status: 503 },
    );
  }
  return NextResponse.json({ status: "ok", database: "up" });
}
