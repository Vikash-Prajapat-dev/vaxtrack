import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { readSettings } from "@/lib/settings";
import { clinicSchema, ROLES } from "@/lib/validation";
import { apiRoute, readJson } from "@/server/api";
import { audit } from "@/server/audit";
import { ApiError } from "@/server/errors";

async function findClinic() {
  const clinic = await db.clinic.findFirst();
  if (!clinic) throw new ApiError(404, "NOT_FOUND", "Run the seed to create the clinic");
  return clinic;
}

export const GET = apiRoute(ROLES, async () => {
  const clinic = await findClinic();
  return NextResponse.json({ ...clinic, settings: readSettings(clinic.settings) });
});

export const PATCH = apiRoute(["ADMIN"], async ({ request, user, ip }) => {
  const data = await readJson(request, clinicSchema);
  const clinic = await findClinic();
  const saved = await db.clinic.update({ where: { id: clinic.id }, data });
  await audit(db, {
    actorUserId: user.id,
    action: "clinic.update",
    entity: "clinic",
    entityId: saved.id,
    ip,
    meta: data,
  });
  return NextResponse.json(saved);
});
