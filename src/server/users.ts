import type { PrismaClient, User } from "@prisma/client";
import type { z } from "zod";
import type { createUserSchema, updateUserSchema } from "@/lib/validation";
import { audit } from "./audit";
import { ApiError } from "./errors";
import { countAttempt, lockAccount, MAX_FAILED_LOGINS } from "./login";
import { hashPassword, verifyPassword } from "./password";

interface Actor {
  id: string;
  ip: string | null;
}

/** Never send passwordHash to a client. */
function publicUser(user: User) {
  return {
    id: user.id,
    name: user.name,
    phone: user.phone,
    role: user.role,
    active: user.active,
  };
}

export async function listUsers(db: PrismaClient) {
  const users = await db.user.findMany({ orderBy: [{ active: "desc" }, { name: "asc" }] });
  return users.map(publicUser);
}

export async function createUser(
  db: PrismaClient,
  actor: Actor,
  { password, ...data }: z.infer<typeof createUserSchema>,
) {
  const user = await db.user.create({ data: { ...data, passwordHash: await hashPassword(password) } });
  await audit(db, {
    actorUserId: actor.id,
    action: "user.create",
    entity: "user",
    entityId: user.id,
    ip: actor.ip,
    meta: { role: user.role },
  });
  return publicUser(user);
}

export async function updateUser(
  db: PrismaClient,
  actor: Actor,
  id: string,
  { password, ...data }: z.infer<typeof updateUserSchema>,
) {
  const passwordHash = password ? await hashPassword(password) : undefined;

  const user = await db.$transaction(
    async (tx) => {
      const current = await tx.user.findUnique({ where: { id } });
      if (!current) throw new ApiError(404, "NOT_FOUND", "User not found");

      const role = data.role ?? current.role;
      const active = data.active ?? current.active;
      if (current.role === "ADMIN" && current.active && (role !== "ADMIN" || !active)) {
        const others = await tx.user.count({ where: { role: "ADMIN", active: true, id: { not: id } } });
        if (others === 0) throw new ApiError(409, "LAST_ADMIN", "There must be one active admin");
      }

      return tx.user.update({
        where: { id },
        data: {
          ...data,
          // A reset password signs the user out everywhere and lifts a lock.
          ...(passwordHash && {
            passwordHash,
            tokenVersion: { increment: 1 },
            failedLogins: 0,
            lockedUntil: null,
          }),
        },
      });
    },
    // Two admins demoting each other at once must not both succeed.
    { isolationLevel: "Serializable" },
  );

  await audit(db, {
    actorUserId: actor.id,
    action: "user.update",
    entity: "user",
    entityId: id,
    ip: actor.ip,
    meta: { ...data, passwordReset: Boolean(password) },
  });
  return publicUser(user);
}

export async function changeOwnPassword(
  db: PrismaClient,
  actor: Actor,
  currentPassword: string,
  newPassword: string,
) {
  const user = await db.user.findUniqueOrThrow({ where: { id: actor.id } });
  const now = new Date();
  const tooMany = () =>
    new ApiError(429, "TOO_MANY_ATTEMPTS", "Too many wrong attempts. Try again in 15 minutes.");
  if (user.lockedUntil && user.lockedUntil > now) throw tooMany();

  const attempt = await countAttempt(db, user.id);
  const correct =
    attempt <= MAX_FAILED_LOGINS && (await verifyPassword(currentPassword, user.passwordHash));
  if (!correct) {
    if (attempt < MAX_FAILED_LOGINS) {
      throw new ApiError(400, "WRONG_PASSWORD", "The current password is wrong");
    }
    await lockAccount(db, user.id, now);
    throw tooMany();
  }
  await db.user.update({
    where: { id: actor.id },
    data: {
      passwordHash: await hashPassword(newPassword),
      tokenVersion: { increment: 1 },
      failedLogins: 0,
    },
  });
  await audit(db, {
    actorUserId: actor.id,
    action: "user.password",
    entity: "user",
    entityId: actor.id,
    ip: actor.ip,
  });
}
