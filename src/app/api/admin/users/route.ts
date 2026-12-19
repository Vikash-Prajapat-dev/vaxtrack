import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { createUserSchema } from "@/lib/validation";
import { apiRoute, readJson } from "@/server/api";
import { createUser, listUsers } from "@/server/users";

export const GET = apiRoute(["ADMIN"], async () => NextResponse.json(await listUsers(db)));

export const POST = apiRoute(["ADMIN"], async ({ request, user, ip }) => {
  const input = await readJson(request, createUserSchema);
  return NextResponse.json(await createUser(db, { id: user.id, ip }, input), { status: 201 });
});
