// Shape and consistency rules for schedule data (the seed file now, the admin
// CSV import in Phase 2).
import { z } from "zod";

const days = z.number().int().min(0);
const doseRef = z.object({ vaccine: z.string().min(1), dose: z.number().int().min(0) });

const scheduleFileSchema = z.object({
  version: z.string().min(1),
  vaccines: z
    .array(
      z.object({
        code: z.string().min(1),
        name: z.string().min(1),
        route: z.string().min(1),
        notes: z.string().optional(),
      }),
    )
    .min(1),
  rows: z
    .array(
      z.object({
        vaccine: z.string().min(1),
        dose: z.number().int().min(0),
        earliestDays: days,
        recommendedDays: days,
        latestDays: days.nullable(),
        minGapDays: days.nullable(),
        requires: doseRef.nullable(),
        active: z.boolean(),
      }),
    )
    .min(1),
});

export type ScheduleFile = z.infer<typeof scheduleFileSchema>;
export type ScheduleFileRow = ScheduleFile["rows"][number];

export function doseKey(ref: { vaccine: string; dose: number }): string {
  return `${ref.vaccine}-${ref.dose}`;
}

/** Throws with every problem found, so a bad file never half-loads. */
export function parseScheduleFile(input: unknown): ScheduleFile {
  const file = scheduleFileSchema.parse(input);
  const problems: string[] = [];
  const codes = new Set(file.vaccines.map((v) => v.code));
  if (codes.size !== file.vaccines.length) problems.push("Duplicate vaccine code");

  const byKey = new Map<string, ScheduleFileRow>();
  for (const row of file.rows) {
    const key = doseKey(row);
    if (byKey.has(key)) problems.push(`${key}: listed twice`);
    byKey.set(key, row);
  }

  for (const row of file.rows) {
    const key = doseKey(row);
    if (!codes.has(row.vaccine)) problems.push(`${key}: unknown vaccine`);
    if (row.recommendedDays < row.earliestDays) {
      problems.push(`${key}: recommended age is before earliest age`);
    }
    if (row.latestDays !== null && row.latestDays < row.recommendedDays) {
      problems.push(`${key}: latest age is before recommended age`);
    }
    if (row.requires) {
      const previous = byKey.get(doseKey(row.requires));
      if (!previous) problems.push(`${key}: requires a dose that is not listed`);
      else if (previous.earliestDays >= row.earliestDays) {
        // Also rules out cycles.
        problems.push(`${key}: the required dose must have a lower earliest age`);
      } else if (row.active && !previous.active) {
        problems.push(`${key}: active but the required dose is inactive`);
      }
    }
  }

  if (problems.length > 0) throw new Error(`Invalid schedule:\n${problems.join("\n")}`);
  return file;
}
