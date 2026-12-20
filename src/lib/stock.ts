// Stock maths. Pure functions; dates are "YYYY-MM-DD".
import { daysBetween } from "./dates";

export interface BatchStock {
  vaccineId: string;
  expiry: string;
  qtyReceived: number;
  qtyWasted: number;
  used: number;
}

export const WASTE_REASONS = ["OPEN_VIAL", "EXPIRED", "COLD_CHAIN", "BROKEN", "OTHER"] as const;

export type ExpiryState = "expired" | "near" | "ok";

export function remaining(batch: BatchStock): number {
  return batch.qtyReceived - batch.used - batch.qtyWasted;
}

/** A batch may still be used on its expiry date. */
export function expiryState(expiry: string, today: string, nearExpiryDays: number): ExpiryState {
  const daysLeft = daysBetween(today, expiry);
  if (daysLeft < 0) return "expired";
  return daysLeft <= nearExpiryDays ? "near" : "ok";
}

/** Vaccines whose unexpired stock is at or below the threshold. */
export function lowStockVaccines(
  vaccineIds: string[],
  batches: BatchStock[],
  today: string,
  threshold: number,
): { vaccineId: string; usable: number }[] {
  return vaccineIds
    .map((vaccineId) => ({
      vaccineId,
      usable: batches
        .filter((b) => b.vaccineId === vaccineId && daysBetween(today, b.expiry) >= 0)
        .reduce((sum, b) => sum + Math.max(0, remaining(b)), 0),
    }))
    .filter((v) => v.usable <= threshold);
}
