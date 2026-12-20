import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { updateUserSchema } from "@/lib/validation";
import { apiRoute, readJson } from "@/server/api";
import { refuseInDemo } from "@/server/demo";
import { updateUser } from "@/server/users";

export const PATCH = apiRoute(["ADMIN"], async ({ request, user, ip, params }) => {
  refuseInDemo();
  const input = await readJson(request, updateUserSchema);
  return NextResponse.json(await updateUser(db, { id: user.id, ip }, params.id!, input));
});
