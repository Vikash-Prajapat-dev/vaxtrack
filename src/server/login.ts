import type { PrismaClient, Role } from "@prisma/client";
import { isDemo } from "@/lib/demo";
import { normalisePhone } from "@/lib/validation";
import { audit } from "./audit";
import { hashPassword, verifyPassword } from "./password";

export const MAX_FAILED_LOGINS = 5;
export const LOCK_MINUTES = 15;

export interface SessionUser {
  id: string;
  name: string;
  role: Role;
  tokenVersion: number;
}

export type LoginResult =
  | { ok: true; user: SessionUser }
  | { ok: false; reason: "invalid" | "locked" };

/** Returns how many attempts are now on record, including this one. */
export async function countAttempt(db: PrismaClient, userId: string): Promise<number> {
  const { failedLogins } = await db.user.update({
    where: { id: userId },
    data: { failedLogins: { increment: 1 } },
    select: { failedLogins: true },
  });
  return failedLogins;
}

/** Every lock has an end time, so no account can stay locked for good. */
export async function lockAccount(db: PrismaClient, userId: string, now: Date): Promise<void> {
  await db.user.update({
    where: { id: userId },
    data: { failedLogins: 0, lockedUntil: new Date(now.getTime() + LOCK_MINUTES * 60_000) },
  });
}

// Compared against when the phone is unknown, so both cases take as long.
let dummyHash: Promise<string> | undefined;

export async function verifyLogin(
  db: PrismaClient,
  phone: string,
  password: string,
  ip: string | null,
  now: Date = new Date(),
): Promise<LoginResult> {
  const user = await db.user.findUnique({ where: { phone: normalisePhone(phone) } });

  if (!user || !user.active) {
    dummyHash ??= hashPassword("not-a-real-password");
    await verifyPassword(password, await dummyHash);
    return { ok: false, reason: "invalid" };
  }

  if (user.lockedUntil && user.lockedUntil > now) return { ok: false, reason: "locked" };

  // Counted before the password check so that parallel guesses cannot all
  // slip in under the limit.
  const attempt = await countAttempt(db, user.id);
  // The demo's passwords are public, and a lock would shut out every visitor.
  const lockable = !isDemo();
  if (lockable && attempt > MAX_FAILED_LOGINS) {
    await lockAccount(db, user.id, now);
    return { ok: false, reason: "locked" };
  }

  if (!(await verifyPassword(password, user.passwordHash))) {
    const lock = lockable && attempt >= MAX_FAILED_LOGINS;
    if (lock) await lockAccount(db, user.id, now);
    await audit(db, {
      actorUserId: user.id,
      action: lock ? "login.locked" : "login.failed",
      entity: "user",
      entityId: user.id,
      ip,
    });
    return { ok: false, reason: lock ? "locked" : "invalid" };
  }

  await db.user.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: null } });
  await audit(db, { actorUserId: user.id, action: "login", entity: "user", entityId: user.id, ip });

  return {
    ok: true,
    user: { id: user.id, name: user.name, role: user.role, tokenVersion: user.tokenVersion },
  };
}
