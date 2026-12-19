import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { updateUserSchema } from "@/lib/validation";
import { apiRoute, readJson } from "@/server/api";
import { updateUser } from "@/server/users";

export const PATCH = apiRoute(["ADMIN"], async ({ request, user, ip, params }) => {
  const input = await readJson(request, updateUserSchema);
  return NextResponse.json(await updateUser(db, { id: user.id, ip }, params.id!, input));
});
