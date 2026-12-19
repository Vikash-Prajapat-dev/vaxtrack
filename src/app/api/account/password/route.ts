import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { changePasswordSchema, ROLES } from "@/lib/validation";
import { apiRoute, readJson } from "@/server/api";
import { changeOwnPassword } from "@/server/users";

export const POST = apiRoute(ROLES, async ({ request, user, ip }) => {
  const { currentPassword, newPassword } = await readJson(request, changePasswordSchema);
  await changeOwnPassword(db, { id: user.id, ip }, currentPassword, newPassword);
  return NextResponse.json({ ok: true });
});
