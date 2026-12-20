import type { Prisma, PrismaClient } from "@prisma/client";

type Db = PrismaClient | Prisma.TransactionClient;

export interface AuditEntry {
  actorUserId: string | null;
  action: string;
  entity: string;
  entityId?: string | null;
  ip?: string | null;
  meta?: Prisma.InputJsonValue;
}

export async function audit(db: Db, entry: AuditEntry): Promise<void> {
  await db.auditLog.create({ data: entry });
}

export const AUDIT_PAGE_SIZE = 50;

/** Newest first. */
export async function auditPage(db: PrismaClient, page: number) {
  const total = await db.auditLog.count();
  const pages = Math.max(1, Math.ceil(total / AUDIT_PAGE_SIZE));
  const current = Number.isInteger(page) ? Math.min(Math.max(page, 1), pages) : 1;
  const entries = await db.auditLog.findMany({
    include: { actor: { select: { name: true } } },
    orderBy: [{ at: "desc" }, { id: "desc" }],
    skip: (current - 1) * AUDIT_PAGE_SIZE,
    take: AUDIT_PAGE_SIZE,
  });
  return {
    page: current,
    pages,
    total,
    entries: entries.map((e) => ({
      id: e.id,
      at: e.at.toISOString(),
      actor: e.actor?.name ?? null,
      action: e.action,
      entity: e.entity,
      entityId: e.entityId,
      ip: e.ip,
      meta: e.meta,
    })),
  };
}

/** Behind no proxy this header can be forged, so treat the address as a hint. */
export function clientIp(request: Request): string | null {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null;
}
