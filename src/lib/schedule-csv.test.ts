import { describe, expect, it } from "vitest";
import raw from "../../prisma/seed/schedule.json";
import { parseCsv, toCsv } from "./csv";
import { csvToScheduleRows, diffSchedule, scheduleToCsv } from "./schedule-csv";
import { parseScheduleFile } from "./schedule-file";

const seed = parseScheduleFile(raw).rows;

describe("csv", () => {
  it("reads quotes, commas, CRLF, a BOM and blank lines", () => {
    expect(parseCsv('﻿a,b\r\n\r\n"x,1","say ""hi"""\r\n')).toEqual([
      ["a", "b"],
      ["x,1", 'say "hi"'],
    ]);
  });

  it("rejects an unclosed quote", () => {
    expect(() => parseCsv('a,"b')).toThrow(/never closed/);
  });

  it("stops spreadsheet formulas when writing", () => {
    expect(toCsv([["=1+1", -2]])).toBe("'=1+1,-2\r\n");
  });
});

describe("schedule CSV", () => {
  it("round-trips the seed schedule", () => {
    expect(csvToScheduleRows(scheduleToCsv(seed))).toEqual(seed);
  });

  it("reports every bad cell with its line number", () => {
    const text =
      "vaccine,dose,earliest_days,recommended_days,latest_days,min_gap_days,requires,active\n" +
      "BCG,one,0,0,,,x,maybe\n";
    expect(() => csvToScheduleRows(text)).toThrow(/Line 2: requires[\s\S]*Line 2: active[\s\S]*Line 2: dose/);
  });

  it("reports missing columns", () => {
    expect(() => csvToScheduleRows("vaccine,dose\nBCG,1\n")).toThrow(/Missing columns: earliest_days/);
  });
});

describe("diffSchedule", () => {
  it("lists added, changed and switched-off rows", () => {
    const next = structuredClone(seed).filter((r) => !(r.vaccine === "TD" && r.dose === 2));
    next[0]!.latestDays = 300;
    next.push({ ...next[0]!, dose: 9 });
    expect(diffSchedule(seed, next)).toEqual({
      added: ["BCG-9"],
      changed: [{ key: "BCG-1", changes: ["latest_days: 365 → 300"] }],
      deactivated: ["TD-2"],
      unchanged: seed.length - 2,
    });
  });
});
