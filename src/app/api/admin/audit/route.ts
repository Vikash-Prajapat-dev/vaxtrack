import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { apiRoute } from "@/server/api";
import { auditPage } from "@/server/audit";

export const GET = apiRoute(["ADMIN"], async ({ request }) => {
  const page = Number(new URL(request.url).searchParams.get("page"));
  return NextResponse.json(await auditPage(db, page));
});
