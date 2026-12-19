import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { updateVaccineSchema } from "@/lib/validation";
import { apiRoute, readJson } from "@/server/api";
import { audit } from "@/server/audit";

export const PATCH = apiRoute(["ADMIN"], async ({ request, user, ip, params }) => {
  const data = await readJson(request, updateVaccineSchema);
  const vaccine = await db.vaccine.update({ where: { id: params.id! }, data });
  await audit(db, {
    actorUserId: user.id,
    action: "vaccine.update",
    entity: "vaccine",
    entityId: vaccine.id,
    ip,
    meta: data,
  });
  return NextResponse.json(vaccine);
});
