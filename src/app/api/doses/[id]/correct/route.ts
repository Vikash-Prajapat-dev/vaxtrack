import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { correctDoseSchema } from "@/lib/validation";
import { apiRoute, readJson } from "@/server/api";
import { correctDose } from "@/server/doses";

export const POST = apiRoute(["DOCTOR"], async ({ request, user, ip, params }) => {
  const input = await readJson(request, correctDoseSchema);
  const result = await correctDose(db, { id: user.id, role: user.role, ip }, params.id!, input);
  return NextResponse.json(result, { status: 201 });
});
