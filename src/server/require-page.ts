import type { Role } from "@prisma/client";
import { redirect } from "next/navigation";
import { ROLES } from "@/lib/validation";
import { currentUser, type CurrentUser } from "./current-user";

/** Every signed-in page calls this: layouts are not re-run on each navigation. */
export async function requirePage(roles: readonly Role[] = ROLES): Promise<CurrentUser> {
  const user = await currentUser();
  if (!user) redirect("/login");
  if (!roles.includes(user.role)) redirect("/dashboard");
  return user;
}
