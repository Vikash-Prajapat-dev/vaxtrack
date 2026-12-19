import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { createVaccineSchema } from "@/lib/validation";
import { apiRoute, readJson } from "@/server/api";
import { audit } from "@/server/audit";

export const GET = apiRoute(["ADMIN"], async () =>
  NextResponse.json(await db.vaccine.findMany({ orderBy: { code: "asc" } })),
);

export const POST = apiRoute(["ADMIN"], async ({ request, user, ip }) => {
  const data = await readJson(request, createVaccineSchema);
  const vaccine = await db.vaccine.create({ data });
  await audit(db, {
    actorUserId: user.id,
    action: "vaccine.create",
    entity: "vaccine",
    entityId: vaccine.id,
    ip,
    meta: data,
  });
  return NextResponse.json(vaccine, { status: 201 });
});
