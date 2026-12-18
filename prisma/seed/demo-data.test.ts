import { describe, expect, it } from "vitest";
import raw from "./schedule.json";
import { doseKey, parseScheduleFile } from "../../src/lib/schedule-file";
import { ageAtDose, buildDemoChildren } from "./demo-data";

const { rows } = parseScheduleFile(raw);
const byKey = new Map(rows.map((r) => [doseKey(r), r]));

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
});
