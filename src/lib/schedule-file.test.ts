import { describe, expect, it } from "vitest";
import raw from "../../prisma/seed/schedule.json";
import { doseKey, parseScheduleFile } from "./schedule-file";

const clone = () => structuredClone(raw);

describe("parseScheduleFile", () => {
  it("accepts the seed schedule", () => {
    const file = parseScheduleFile(raw);
    expect(file.rows.map(doseKey)).toContain("PENTA-3");
  });

  it("rejects a duplicate dose", () => {
    const file = clone();
    file.rows.push(file.rows[0]!);
    expect(() => parseScheduleFile(file)).toThrow(/listed twice/);
  });

  it("rejects a recommended age before the earliest age", () => {
    const file = clone();
    file.rows[0]!.earliestDays = 10;
    expect(() => parseScheduleFile(file)).toThrow(/before earliest age/);
  });

  it("rejects a dose that requires a missing dose", () => {
    const file = clone();
    file.rows = file.rows.filter((r) => !(r.vaccine === "PENTA" && r.dose === 1));
    expect(() => parseScheduleFile(file)).toThrow(/PENTA-2: requires a dose/);
  });
});
