import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { anonymiseSchema } from "@/lib/validation";
import { apiRoute, readJson } from "@/server/api";
import { anonymiseChild, retentionList } from "@/server/privacy";

export const GET = apiRoute(["ADMIN"], async () => NextResponse.json(await retentionList(db)));

export const POST = apiRoute(["ADMIN"], async ({ request, user, ip }) => {
  const input = await readJson(request, anonymiseSchema);
  return NextResponse.json(await anonymiseChild(db, { id: user.id, ip }, input));
});
