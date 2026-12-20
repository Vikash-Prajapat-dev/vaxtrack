import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { apiRoute } from "@/server/api";
import { ApiError } from "@/server/errors";
import { csvResponse, isReportKind, report, reportCsv } from "@/server/reports";

export const GET = apiRoute(["DOCTOR", "ADMIN"], async ({ request, params }) => {
  const kind = params.kind ?? "";
  if (!isReportKind(kind)) throw new ApiError(404, "NOT_FOUND", "No such report");
  const data = await report(db, kind);
  if (new URL(request.url).searchParams.get("format") !== "csv") return NextResponse.json(data);
  return csvResponse(`${kind}.csv`, reportCsv(data));
});
