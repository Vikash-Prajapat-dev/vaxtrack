import { db } from "@/lib/db";

export async function checkHealth(): Promise<{ ok: boolean; scheduleRows: number }> {
  try {
    const scheduleRows = await db.scheduleRow.count({ where: { active: true } });
    return { ok: true, scheduleRows };
  } catch (error) {
    console.error("Health check failed:", error);
    return { ok: false, scheduleRows: 0 };
  }
}
