// Invented children for demo and testing. Pure and repeatable: the same "today"
// and schedule give the same data. Ages are relative to today, so no dates are
// written into the code.
import { addDays, daysBetween } from "../../src/lib/dates";
import { doseKey, type ScheduleFileRow } from "../../src/lib/schedule-file";

export type Profile = "complete" | "due" | "overdue";

export interface DemoChild {
  regNo: string;
  name: string;
  sex: "MALE" | "FEMALE";
  dob: string;
  guardianName: string;
  guardianPhone: string;
  area: string;
  profile: Profile;
  doses: { key: string; givenOn: string }[];
}

const BOYS = ["Aarav", "Vivaan", "Aditya", "Ishaan", "Kabir", "Arjun", "Reyansh", "Ayaan", "Dhruv", "Rudra"];
const GIRLS = ["Ananya", "Diya", "Aadhya", "Saanvi", "Myra", "Ira", "Kiara", "Navya", "Zara", "Meera"];
const GUARDIANS = ["Sunita", "Rakesh", "Pooja", "Imran", "Kavita", "Manoj", "Farah", "Deepak", "Lakshmi", "Harpreet"];
const SURNAMES = ["Sharma", "Verma", "Khan", "Patil", "Reddy", "Singh", "Das", "Nair", "Gupta", "Joshi"];
const AREAS = ["Shivaji Nagar", "Gandhi Colony", "Station Road", "Nehru Ward", "Old Market", "Lake View"];

/** Small seeded generator (mulberry32) for repeatable demo data. */
function randomSource(seed: number) {
  let state = seed;
  return function next(): number {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DUE_WINDOW_DAYS = 7;

export function buildDemoChildren(
  rows: ScheduleFileRow[],
  today: string,
  count = 80,
): DemoChild[] {
  const random = randomSource(20260101);
  const int = (min: number, max: number) => min + Math.floor(random() * (max - min + 1));
  const pick = <T>(list: T[]): T => list[Math.floor(random() * list.length)]!;

  const ordered = rows.filter((r) => r.active).sort((a, b) => a.earliestDays - b.earliestDays);
  // Due points after birth and within the first two years.
  const duePoints = [...new Set(ordered.map((r) => r.recommendedDays))].filter(
    (d) => d > 0 && d <= 730,
  );

  return Array.from({ length: count }, (_, i) => {
    // Fixed mix out of every 20: 11 complete, 5 due, 4 overdue.
    const slot = i % 20;
    const profile: Profile = slot < 11 ? "complete" : slot < 16 ? "due" : "overdue";

    let ageDays: number;
    let skipFrom = Number.POSITIVE_INFINITY; // doses recommended at or after this age are missed
    if (profile === "due") {
      ageDays = pick(duePoints) + int(0, DUE_WINDOW_DAYS - 1);
      skipFrom = ageDays - DUE_WINDOW_DAYS + 1;
    } else if (profile === "overdue") {
      ageDays = int(100, 900);
      skipFrom = pick(duePoints.filter((d) => d < ageDays - 30));
    } else {
      ageDays = random() < 0.6 ? int(1, 365) : int(366, 2200);
    }

    const dob = addDays(today, -ageDays);
    const given = new Map<string, number>(); // dose key -> age in days when given

    for (const row of ordered) {
      if (row.recommendedDays >= skipFrom) continue;
      let at = row.recommendedDays + (row.recommendedDays === 0 ? 0 : int(0, 3));
      if (row.requires) {
        const previous = given.get(doseKey(row.requires));
        if (previous === undefined) continue;
        at = Math.max(at, previous + (row.minGapDays ?? 0));
      }
      if (row.latestDays !== null && at > row.latestDays) continue;
      // A dose whose jitter lands after today is recorded today if already allowed.
      if (at > ageDays && row.recommendedDays <= ageDays) at = ageDays;
      if (at > ageDays) continue;
      if (row.requires && at - given.get(doseKey(row.requires))! < (row.minGapDays ?? 0)) continue;
      given.set(doseKey(row), at);
    }

    const sex = random() < 0.5 ? "MALE" : "FEMALE";
    const surname = pick(SURNAMES);
    const number = String(i + 1).padStart(4, "0");

    return {
      regNo: `DEMO-${number}`,
      name: `${pick(sex === "MALE" ? BOYS : GIRLS)} ${surname}`,
      sex,
      dob,
      guardianName: `${pick(GUARDIANS)} ${surname}`,
      // Starts with 0, so it is not a real Indian mobile number.
      guardianPhone: `000000${number}`,
      area: pick(AREAS),
      profile,
      doses: [...given].map(([key, at]) => ({ key, givenOn: addDays(dob, at) })),
    };
  });
}

/** Used by tests: days of age at which a dose was given. */
export function ageAtDose(child: DemoChild, givenOn: string): number {
  return daysBetween(child.dob, givenOn);
}
