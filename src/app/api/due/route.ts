import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { dueFilterSchema } from "@/lib/validation";
import { apiRoute } from "@/server/api";
import { dueList } from "@/server/due";

export const GET = apiRoute(["NURSE", "DESK", "DOCTOR"], async ({ request }) => {
  const filter = dueFilterSchema.parse(Object.fromEntries(new URL(request.url).searchParams));
  return NextResponse.json(await dueList(db, filter));
});
