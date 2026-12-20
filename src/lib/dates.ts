// Calendar-day helpers. A calendar date is a "YYYY-MM-DD" string so that no
// time of day or server time zone can shift it.

export const CLINIC_TIME_ZONE = "Asia/Kolkata";

const DAY_MS = 86_400_000;

export function todayInKolkata(now: Date = new Date()): string {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: CLINIC_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** UTC midnight of the calendar date, the form Prisma uses for @db.Date. */
export function toDbDate(day: string): Date {
  const date = new Date(`${day}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== day) {
    throw new Error(`Invalid calendar date: ${day}`);
  }
  return date;
}

// The due list does millions of these, and the same few thousand days recur, so
// each conversion is worked out once. The caches are emptied if they ever grow
// large.
const numbers = new Map<string, number>();
const names = new Map<number, string>();
const CACHE_LIMIT = 100_000;

/** Days since 1 January 1970. */
function dayNumber(day: string): number {
  let number = numbers.get(day);
  if (number === undefined) {
    number = toDbDate(day).getTime() / DAY_MS;
    if (numbers.size >= CACHE_LIMIT) numbers.clear();
    numbers.set(day, number);
  }
  return number;
}

export function addDays(day: string, days: number): string {
  const number = dayNumber(day) + days;
  let name = names.get(number);
  if (name === undefined) {
    name = new Date(number * DAY_MS).toISOString().slice(0, 10);
    if (names.size >= CACHE_LIMIT) names.clear();
    names.set(number, name);
  }
  return name;
}

export function daysBetween(from: string, to: string): number {
  return dayNumber(to) - dayNumber(from);
}

/** "18 Dec 2026", in the language of the screen. */
export function formatDay(day: string, locale: string): string {
  return new Intl.DateTimeFormat(`${locale}-IN`, { dateStyle: "medium", timeZone: "UTC" }).format(
    toDbDate(day),
  );
}

/** Age as people say it: days up to 2 months, months up to 2 years, then years. */
export function ageOf(dob: string, today: string) {
  const [by, bm, bd] = dob.split("-").map(Number);
  const [ty, tm, td] = today.split("-").map(Number);
  const months = (ty! - by!) * 12 + (tm! - bm!) - (td! < bd! ? 1 : 0);
  if (months < 2) return { unit: "days" as const, count: daysBetween(dob, today) };
  if (months < 24) return { unit: "months" as const, count: months };
  return { unit: "years" as const, count: Math.floor(months / 12) };
}
