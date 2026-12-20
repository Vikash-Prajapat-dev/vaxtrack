import { describe, expect, it } from "vitest";
import { addDays } from "./dates";
import {
  assessDoses,
  catchUp,
  dueInWindow,
  timeline,
  type GivenDose,
  type ScheduleRule,
} from "./schedule";

// Made-up rules, so these tests do not depend on the real schedule.
const rule = (id: string, over: Partial<ScheduleRule> = {}): ScheduleRule => ({
  id,
  earliestDays: 42,
  recommendedDays: 42,
  latestDays: null,
  minGapDays: null,
  requiresId: null,
  active: true,
  ...over,
});

const A1 = rule("A1");
const A2 = rule("A2", { earliestDays: 70, recommendedDays: 70, minGapDays: 28, requiresId: "A1" });

const dob = "2026-01-01";
const day = (age: number) => addDays(dob, age);
const dose = (id: string, rowId: string, age: number): GivenDose => ({ id, rowId, givenOn: day(age) });

function run(todayAge: number, rules: ScheduleRule[], doses: GivenDose[] = [], graceDays = 7) {
  const entries = timeline({ dob, today: day(todayAge), rules, doses, graceDays, repeatGapDays: 28 });
  return Object.fromEntries(entries.map((e) => [e.rowId, e]));
}

describe("due and overdue boundaries", () => {
  it("is not yet due the day before the earliest age", () => {
    expect(run(41, [A1]).A1).toMatchObject({ status: "NOT_YET_DUE", eligibleOn: day(42) });
  });

  it("is due from the earliest age to recommended plus grace", () => {
    expect(run(42, [A1]).A1!.status).toBe("DUE");
    expect(run(49, [A1]).A1!.status).toBe("DUE");
  });

  it("is overdue the day after the grace period", () => {
    expect(run(50, [A1]).A1).toMatchObject({ status: "OVERDUE", overdueFrom: day(50) });
  });

  it("uses the grace period it is given", () => {
    expect(run(43, [A1], [], 0).A1!.status).toBe("OVERDUE");
    expect(run(72, [A1], [], 30).A1!.status).toBe("DUE");
  });

  it("counts from the recommended age when that is later than the earliest", () => {
    const window = rule("W", { earliestDays: 270, recommendedDays: 300 });
    expect(run(270, [window]).W!.status).toBe("DUE");
    expect(run(307, [window]).W!.status).toBe("DUE");
    expect(run(308, [window]).W!.status).toBe("OVERDUE");
  });
});

describe("latest age", () => {
  const birth = rule("B", { earliestDays: 0, recommendedDays: 0, latestDays: 1 });

  it("can be given on the latest day but not after", () => {
    expect(run(1, [birth]).B!.status).toBe("DUE");
    expect(run(2, [birth]).B!.status).toBe("MISSED");
  });

  it("is missed at once if the minimum gap ends after the latest age", () => {
    const rules = [rule("P1", { latestDays: 365 }), { ...A2, id: "P2", requiresId: "P1", latestDays: 365 }];
    expect(run(362, rules, [dose("d", "P1", 360)]).P2!.status).toBe("MISSED");
  });
});

describe("minimum gap", () => {
  it("is not due while the previous dose is missing", () => {
    expect(run(200, [A1, A2]).A2).toMatchObject({
      status: "NOT_YET_DUE",
      eligibleOn: null,
      waitingForRowId: "A1",
    });
  });

  it("waits for the gap after a late previous dose", () => {
    const late = [dose("d1", "A1", 100)];
    expect(run(127, [A1, A2], late).A2).toMatchObject({ status: "NOT_YET_DUE", eligibleOn: day(128) });
    expect(run(128, [A1, A2], late).A2!.status).toBe("DUE");
    expect(run(135, [A1, A2], late).A2!.status).toBe("DUE");
    expect(run(136, [A1, A2], late).A2!.status).toBe("OVERDUE");
  });

  it("opens the next dose by age alone once the previous one can no longer be given", () => {
    const course = rule("C3", { latestDays: 365 });
    const booster = rule("BOOST", { earliestDays: 486, recommendedDays: 486, minGapDays: 180, requiresId: "C3" });
    expect(run(486, [course, booster]).BOOST!.status).toBe("DUE");
  });
});

describe("validity of a given dose", () => {
  const issues = (doses: GivenDose[], id: string, rules = [A1, A2]) =>
    assessDoses(dob, rules, doses, 28).get(id);

  it("accepts a dose on the earliest day", () => {
    expect(issues([dose("d1", "A1", 42)], "d1")).toEqual([]);
  });

  it("flags a dose given before the earliest age", () => {
    expect(issues([dose("d1", "A1", 41)], "d1")).toEqual(["TOO_EARLY"]);
  });

  it("flags a dose given before the minimum gap", () => {
    const first = dose("d1", "A1", 50);
    expect(issues([first, dose("d2", "A2", 77)], "d2")).toEqual(["TOO_SOON"]);
    expect(issues([first, dose("d2", "A2", 78)], "d2")).toEqual([]);
  });

  it("only notes a dose given after the latest age", () => {
    const limited = rule("L", { latestDays: 100 });
    expect(issues([dose("d", "L", 101)], "d", [limited])).toEqual(["AFTER_LATEST"]);
    expect(run(200, [limited], [dose("d", "L", 101)]).L!.status).toBe("DONE");
  });

  it("asks for a repeat of an invalid dose, after the gap", () => {
    const early = [dose("d1", "A1", 30)];
    expect(run(57, [A1], early).A1).toMatchObject({
      status: "NOT_YET_DUE",
      eligibleOn: day(58),
      invalidDoseIds: ["d1"],
      doneDoseId: null,
    });
    expect(run(58, [A1], early).A1!.status).toBe("DUE");

    const repeated = [...early, dose("d2", "A1", 58)];
    expect(run(60, [A1], repeated).A1).toMatchObject({ status: "DONE", doneDoseId: "d2" });
  });

  it("flags a repeat given too close to the invalid dose", () => {
    const doses = [dose("d1", "A1", 30), dose("d2", "A1", 45)];
    expect(issues(doses, "d2")).toEqual(["TOO_SOON"]);
  });

  it("does not open the next dose on the strength of an invalid one", () => {
    expect(run(100, [A1, A2], [dose("d1", "A1", 30)]).A2).toMatchObject({
      status: "NOT_YET_DUE",
      waitingForRowId: "A1",
    });
  });
});

describe("switched-off doses", () => {
  const off = rule("OFF", { active: false });

  it("are hidden unless one was recorded", () => {
    expect(run(100, [off]).OFF).toBeUndefined();
    expect(run(100, [off], [dose("d", "OFF", 50)]).OFF!.status).toBe("DONE");
  });
});

describe("calendar days", () => {
  const due = (birth: string, age: number) =>
    timeline({
      dob: birth,
      today: birth,
      rules: [rule("X", { earliestDays: age, recommendedDays: age })],
      doses: [],
      graceDays: 7,
      repeatGapDays: 28,
    })[0]!;

  it("crosses a month end", () => {
    expect(due("2026-01-31", 28).eligibleOn).toBe("2026-02-28");
    expect(due("2026-04-30", 1).eligibleOn).toBe("2026-05-01");
  });

  it("crosses a leap day", () => {
    expect(due("2028-02-01", 28).eligibleOn).toBe("2028-02-29");
    expect(due("2027-02-01", 28).eligibleOn).toBe("2027-03-01");
    expect(due("2028-02-29", 365).eligibleOn).toBe("2029-02-28");
  });

  it("crosses a year end", () => {
    expect(due("2026-12-30", 42).eligibleOn).toBe("2027-02-10");
  });
});

describe("catch-up dates", () => {
  const A3 = rule("A3", { earliestDays: 98, recommendedDays: 98, minGapDays: 28, requiresId: "A2" });
  const plan = (todayAge: number, rules: ScheduleRule[], doses: GivenDose[] = []) =>
    Object.fromEntries(
      catchUp({ dob, today: day(todayAge), rules, doses, repeatGapDays: 28 }).map((s) => [
        s.rowId,
        s.earliestOn,
      ]),
    );

  it("spaces a late course by the minimum gaps, starting today", () => {
    expect(plan(200, [A1, A2, A3])).toEqual({ A1: day(200), A2: day(228), A3: day(256) });
  });

  it("counts from a dose already given", () => {
    expect(plan(200, [A1, A2, A3], [dose("d", "A1", 190)])).toEqual({ A2: day(218), A3: day(246) });
  });

  it("keeps a later dose at its earliest age", () => {
    const booster = rule("B", { earliestDays: 486, recommendedDays: 486, minGapDays: 180, requiresId: "A1" });
    expect(plan(200, [A1, booster]).B).toBe(day(486));
    expect(plan(400, [A1, booster]).B).toBe(day(580));
  });

  it("says when a dose can no longer fit before its latest age", () => {
    const rules = [A1, A2, A3].map((r) => ({ ...r, latestDays: 365 }));
    expect(plan(320, rules)).toEqual({ A1: day(320), A2: day(348), A3: null });
  });

  it("leaves out doses that are already too late", () => {
    const birth = rule("BIRTH", { earliestDays: 0, recommendedDays: 0, latestDays: 1 });
    expect(plan(200, [birth, A1])).toEqual({ A1: day(200) });
  });

  it("waits the repeat gap after an invalid dose", () => {
    expect(plan(50, [A1], [dose("d", "A1", 40)]).A1).toBe(day(68));
  });

  it("ignores switched-off doses", () => {
    expect(plan(200, [rule("OFF", { active: false })])).toEqual({});
  });
});

describe("due in a date window", () => {
  // Due from age 42; counted as due until age 49, overdue from 50.
  const at = (todayAge: number) => run(todayAge, [A1]).A1!;
  const inWindow = (todayAge: number, from: number, to: number) =>
    dueInWindow(at(todayAge), day(from), day(to));

  it("includes a dose due now or becoming due inside the window", () => {
    expect(inWindow(45, 45, 51)).toBe(true);
    expect(inWindow(36, 36, 42)).toBe(true);
    expect(inWindow(35, 35, 41)).toBe(false);
  });

  it("leaves out a dose whose due days end before the window", () => {
    expect(inWindow(42, 49, 55)).toBe(true);
    expect(inWindow(42, 50, 56)).toBe(false);
  });

  it("never lists an overdue or completed dose as due", () => {
    expect(inWindow(60, 40, 70)).toBe(false);
    expect(dueInWindow(run(45, [A1], [dose("d", "A1", 42)]).A1!, day(40), day(60))).toBe(false);
  });
});
