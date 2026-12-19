import { describe, expect, it } from "vitest";
import { expiryState, lowStockVaccines, remaining, type BatchStock } from "./stock";

const batch = (over: Partial<BatchStock> = {}): BatchStock => ({
  vaccineId: "bcg",
  expiry: "2027-06-30",
  qtyReceived: 50,
  qtyWasted: 0,
  used: 0,
  ...over,
});

describe("remaining", () => {
  it("subtracts used and wasted doses", () => {
    expect(remaining(batch({ used: 12, qtyWasted: 3 }))).toBe(35);
  });
});

describe("expiryState", () => {
  it("is usable on the expiry date and expired the day after", () => {
    expect(expiryState("2026-12-19", "2026-12-19", 30)).toBe("near");
    expect(expiryState("2026-12-18", "2026-12-19", 30)).toBe("expired");
  });

  it("warns up to and including the limit, across a leap day", () => {
    expect(expiryState("2028-03-01", "2028-01-31", 30)).toBe("near");
    expect(expiryState("2028-03-02", "2028-01-31", 30)).toBe("ok");
  });
});

describe("lowStockVaccines", () => {
  it("ignores expired batches and counts a vaccine with no batch as empty", () => {
    const batches = [batch({ qtyReceived: 100, expiry: "2026-01-01" }), batch({ qtyReceived: 10 })];
    expect(lowStockVaccines(["bcg", "mr"], batches, "2026-12-19", 10)).toEqual([
      { vaccineId: "bcg", usable: 10 },
      { vaccineId: "mr", usable: 0 },
    ]);
    expect(lowStockVaccines(["bcg"], batches, "2026-12-19", 9)).toEqual([]);
  });
});
