import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { wastageSchema } from "@/lib/validation";
import { apiRoute, readJson } from "@/server/api";
import { recordWastage } from "@/server/stock";

export const POST = apiRoute(["NURSE", "ADMIN"], async ({ request, user, ip, params }) => {
  const input = await readJson(request, wastageSchema);
  const result = await recordWastage(db, { id: user.id, ip }, params.id!, input);
  return NextResponse.json(result, { status: 201 });
});
