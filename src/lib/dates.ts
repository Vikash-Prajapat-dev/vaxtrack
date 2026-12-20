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

export function addDays(day: string, days: number): string {
  return new Date(toDbDate(day).getTime() + days * DAY_MS).toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((toDbDate(to).getTime() - toDbDate(from).getTime()) / DAY_MS);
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
