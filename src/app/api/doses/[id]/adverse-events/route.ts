import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { adverseEventSchema } from "@/lib/validation";
import { apiRoute, readJson } from "@/server/api";
import { addAdverseEvent } from "@/server/doses";

export const POST = apiRoute(["NURSE", "DOCTOR"], async ({ request, user, ip, params }) => {
  const input = await readJson(request, adverseEventSchema);
  const result = await addAdverseEvent(db, { id: user.id, role: user.role, ip }, params.id!, input);
  return NextResponse.json(result, { status: 201 });
});
