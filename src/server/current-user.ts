import type { Role } from "@prisma/client";
import { auth } from "@/auth";
import { db } from "@/lib/db";

export interface CurrentUser {
  id: string;
  name: string;
  role: Role;
}

/**
 * The signed-in user as the database sees them now, so that deactivating a
 * user, changing a role or resetting a password takes effect at once.
 */
export async function currentUser(): Promise<CurrentUser | null> {
  const session = await auth();
  const claim = session?.user as { id?: string; tokenVersion?: number } | undefined;
  if (!claim?.id) return null;

  const user = await db.user.findUnique({ where: { id: claim.id } });
  if (!user || !user.active || user.tokenVersion !== claim.tokenVersion) return null;
  return { id: user.id, name: user.name, role: user.role };
}
