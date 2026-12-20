import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { apiRoute } from "@/server/api";
import { childTimeline } from "@/server/doses";

export const GET = apiRoute(["NURSE", "DOCTOR", "DESK"], async ({ params }) =>
  NextResponse.json(await childTimeline(db, params.id!)),
);
