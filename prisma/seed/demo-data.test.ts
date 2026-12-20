import { describe, expect, it } from "vitest";
import raw from "./schedule.json";
import { timeline, type ScheduleRule } from "../../src/lib/schedule";
import { doseKey, parseScheduleFile } from "../../src/lib/schedule-file";
import { ageAtDose, buildDemoChildren } from "./demo-data";

const { rows } = parseScheduleFile(raw);
const byKey = new Map(rows.map((r) => [doseKey(r), r]));
const rules: ScheduleRule[] = rows.map((r) => ({
  ...r,
  id: doseKey(r),
  requiresId: r.requires ? doseKey(r.requires) : null,
}));

// Several "todays", including a leap day, so a date-dependent bug shows up.
describe.each(["2026-12-18", "2028-02-29", "2027-01-01"])("demo data for %s", (today) => {
  const children = buildDemoChildren(rows, today);

  it("has 80 children in all three profiles", () => {
    expect(children).toHaveLength(80);
    expect(new Set(children.map((c) => c.profile))).toEqual(new Set(["complete", "due", "overdue"]));
    expect(new Set(children.map((c) => c.regNo)).size).toBe(80);
  });

  it("never records an invalid or future dose", () => {
    for (const child of children) {
      for (const dose of child.doses) {
        const row = byKey.get(dose.key)!;
        const age = ageAtDose(child, dose.givenOn);
        expect(dose.givenOn <= today).toBe(true);
        expect(age).toBeGreaterThanOrEqual(row.earliestDays);
        if (row.latestDays !== null) expect(age).toBeLessThanOrEqual(row.latestDays);
        if (row.requires) {
          const previous = child.doses.find((d) => d.key === doseKey(row.requires!));
          expect(previous).toBeDefined();
          expect(age - ageAtDose(child, previous!.givenOn)).toBeGreaterThanOrEqual(row.minGapDays ?? 0);
        }
      }
    }
  });

  it("matches its profile when the due dates are worked out", () => {
    for (const child of children) {
      const entries = timeline({
        dob: child.dob,
        today,
        rules,
        doses: child.doses.map((d) => ({ id: d.key, rowId: d.key, givenOn: d.givenOn })),
        graceDays: 7,
        repeatGapDays: 28,
      });
      expect(entries.flatMap((e) => e.invalidDoseIds)).toEqual([]);
      const open = entries.filter((e) => e.status === "DUE" || e.status === "OVERDUE");
      const overdue = open.filter((e) => e.status === "OVERDUE").map((e) => e.rowId);
      if (child.profile === "overdue") expect(overdue.length, child.regNo).toBeGreaterThan(0);
      else expect(overdue, `${child.regNo} ${child.profile}`).toEqual([]);
      if (child.profile === "due") expect(open.length, child.regNo).toBeGreaterThan(0);
    }
  });
});
