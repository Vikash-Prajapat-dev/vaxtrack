import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import {
  CHILD_STATUSES,
  createChildSchema,
  ROLES,
  updateChildSchema,
} from "@/lib/validation";
import { apiRoute, readJson } from "@/server/api";
import { registerChild, searchChildren, updateChild } from "@/server/children";

const searchSchema = z.object({
  q: z.string().max(100).optional(),
  status: z.enum(CHILD_STATUSES).optional(),
});

export const GET = apiRoute(ROLES, async ({ request, user }) => {
  const query = searchSchema.parse(Object.fromEntries(new URL(request.url).searchParams));
  return NextResponse.json(await searchChildren(db, user, query));
});

export const POST = apiRoute(ROLES, async ({ request, user, ip }) => {
  const input = await readJson(request, createChildSchema);
  const child = await registerChild(db, { id: user.id, role: user.role, ip }, input);
  return NextResponse.json(child, { status: 201 });
});

export const PATCH = apiRoute(ROLES, async ({ request, user, ip }) => {
  const input = await readJson(request, updateChildSchema);
  return NextResponse.json(await updateChild(db, { id: user.id, role: user.role, ip }, input));
});
