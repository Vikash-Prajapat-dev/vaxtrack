import { describe, expect, it } from "vitest";
import { addDays, daysBetween, toDbDate, todayInKolkata, ageOf } from "./dates";

describe("todayInKolkata", () => {
  it("is already the next day in India late in the UTC evening", () => {
    expect(todayInKolkata(new Date("2026-03-31T18:29:59Z"))).toBe("2026-03-31");
    expect(todayInKolkata(new Date("2026-03-31T18:30:00Z"))).toBe("2026-04-01");
  });
});

describe("addDays", () => {
  it("crosses month and year ends", () => {
    expect(addDays("2026-01-31", 1)).toBe("2026-02-01");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("handles leap years", () => {
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2027-02-28", 1)).toBe("2027-03-01");
    expect(addDays("2028-01-18", 42)).toBe("2028-02-29");
  });
});

describe("daysBetween", () => {
  it("counts calendar days, signed", () => {
    expect(daysBetween("2028-02-01", "2028-03-01")).toBe(29);
    expect(daysBetween("2026-03-01", "2026-02-01")).toBe(-28);
  });
});

describe("toDbDate", () => {
  it("rejects dates that do not exist", () => {
    expect(() => toDbDate("2027-02-29")).toThrow();
    expect(() => toDbDate("2026-13-01")).toThrow();
  });
});

describe("ageOf", () => {
  it("counts days, then whole months, then whole years", () => {
    expect(ageOf("2026-01-31", "2026-03-30")).toEqual({ unit: "days", count: 58 });
    expect(ageOf("2026-01-31", "2026-03-31")).toEqual({ unit: "months", count: 2 });
    expect(ageOf("2024-12-20", "2026-12-19")).toEqual({ unit: "months", count: 23 });
    expect(ageOf("2024-12-20", "2026-12-20")).toEqual({ unit: "years", count: 2 });
  });
});
