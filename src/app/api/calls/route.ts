import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { callSchema } from "@/lib/validation";
import { apiRoute, readJson } from "@/server/api";
import { recordCall } from "@/server/calls";

export const POST = apiRoute(["DESK", "NURSE"], async ({ request, user, ip }) => {
  const input = await readJson(request, callSchema);
  const result = await recordCall(db, { id: user.id, role: user.role, ip }, input);
  return NextResponse.json(result, { status: 201 });
});
