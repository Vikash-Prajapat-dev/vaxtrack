import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { createBatchSchema } from "@/lib/validation";
import { apiRoute, readJson } from "@/server/api";
import { addBatch, stockList } from "@/server/stock";

export const GET = apiRoute(["NURSE", "ADMIN"], async () =>
  NextResponse.json(await stockList(db)),
);

export const POST = apiRoute(["NURSE", "ADMIN"], async ({ request, user, ip }) => {
  const input = await readJson(request, createBatchSchema);
  return NextResponse.json(await addBatch(db, { id: user.id, ip }, input), { status: 201 });
});
