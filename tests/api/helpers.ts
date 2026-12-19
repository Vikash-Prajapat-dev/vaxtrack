import type { Role, User } from "@prisma/client";
import { db } from "@/lib/db";
import { defaultSettings } from "@/lib/settings";
import { importSchedule } from "@/server/schedule";

/** The session the mocked auth() returns. */
export const session: { user: { id: string; tokenVersion: number } | null } = { user: null };

export function signInAs(user: User | null) {
  session.user = user ? { id: user.id, tokenVersion: user.tokenVersion } : null;
}

export async function resetDatabase() {
  await db.$executeRawUnsafe(
    'TRUNCATE "audit_log", "call_log", "adverse_event", "dose", "batch", "schedule_row", "vaccine", "child", "user", "clinic" CASCADE',
  );
  signInAs(null);
}

export async function createRoleUsers(): Promise<Record<Role, User>> {
  const make = (role: Role, n: number) =>
    db.user.create({
      data: { name: role, role, phone: `000000000${n}`, passwordHash: "!no-login" },
    });
  return {
    ADMIN: await make("ADMIN", 1),
    DOCTOR: await make("DOCTOR", 2),
    NURSE: await make("NURSE", 3),
    DESK: await make("DESK", 4),
  };
}

export async function createClinic() {
  return db.clinic.create({
    data: {
      name: "Test Clinic",
      address: "Ward 1",
      phone: "0000000000",
      settings: { ...defaultSettings },
    },
  });
}

export async function loadSeedSchedule() {
  const admin = await db.user.findFirstOrThrow({ where: { role: "ADMIN" } });
  await importSchedule(db, { id: admin.id, ip: null }, { source: "seed", apply: true });
}

export function request(method: string, body?: unknown, headers: Record<string, string> = {}) {
  return new Request("http://localhost:3011/api/test", {
    method,
    headers: { host: "localhost:3011", "content-type": "application/json", ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

export const params = (values: Record<string, string> = {}) => ({ params: Promise.resolve(values) });
