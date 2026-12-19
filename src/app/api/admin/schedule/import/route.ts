import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { importScheduleSchema } from "@/lib/validation";
import { apiRoute, readJson } from "@/server/api";
import { importSchedule } from "@/server/schedule";

export const POST = apiRoute(["ADMIN"], async ({ request, user, ip }) => {
  const input = await readJson(request, importScheduleSchema);
  return NextResponse.json(await importSchedule(db, { id: user.id, ip }, input));
});
