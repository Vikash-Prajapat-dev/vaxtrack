// The admin's schedule CSV, and the comparison shown before an import is applied.
import { parseCsv, toCsv } from "./csv";
import { doseKey, type ScheduleFileRow } from "./schedule-file";

export const SCHEDULE_CSV_HEADER = [
  "vaccine",
  "dose",
  "earliest_days",
  "recommended_days",
  "latest_days",
  "min_gap_days",
  "requires",
  "active",
] as const;

export function scheduleToCsv(rows: ScheduleFileRow[]): string {
  return toCsv([
    [...SCHEDULE_CSV_HEADER],
    ...rows.map((r) => [
      r.vaccine,
      r.dose,
      r.earliestDays,
      r.recommendedDays,
      r.latestDays,
      r.minGapDays,
      r.requires ? doseKey(r.requires) : null,
      r.active ? "yes" : "no",
    ]),
  ]);
}

/** Throws with one line per problem, numbered as in the spreadsheet. */
export function csvToScheduleRows(text: string): ScheduleFileRow[] {
  const [header, ...lines] = parseCsv(text);
  const names = header?.map((h) => h.trim().toLowerCase()) ?? [];
  const missing = SCHEDULE_CSV_HEADER.filter((column) => !names.includes(column));
  if (missing.length > 0) throw new Error(`Missing columns: ${missing.join(", ")}`);
  if (lines.length === 0) throw new Error("The file has no schedule rows");

  const problems: string[] = [];
  const rows = lines.map((line, index): ScheduleFileRow => {
    const at = `Line ${index + 2}`;
    const get = (column: (typeof SCHEDULE_CSV_HEADER)[number]) =>
      (line[names.indexOf(column)] ?? "").trim();

    const whole = (column: (typeof SCHEDULE_CSV_HEADER)[number]) => {
      const text = get(column);
      if (!/^\d{1,5}$/.test(text)) problems.push(`${at}: ${column} must be a whole number`);
      return Number(text);
    };
    const optional = (column: (typeof SCHEDULE_CSV_HEADER)[number]) =>
      get(column) === "" ? null : whole(column);

    let requires: ScheduleFileRow["requires"] = null;
    if (get("requires") !== "") {
      const match = /^([A-Za-z0-9_]+)-(\d{1,3})$/.exec(get("requires"));
      if (match) requires = { vaccine: match[1]!.toUpperCase(), dose: Number(match[2]) };
      else problems.push(`${at}: requires must look like PENTA-1`);
    }

    const active = get("active").toLowerCase();
    if (!["yes", "no", "true", "false"].includes(active)) {
      problems.push(`${at}: active must be yes or no`);
    }

    return {
      vaccine: get("vaccine").toUpperCase(),
      dose: whole("dose"),
      earliestDays: whole("earliest_days"),
      recommendedDays: whole("recommended_days"),
      latestDays: optional("latest_days"),
      minGapDays: optional("min_gap_days"),
      requires,
      active: active === "yes" || active === "true",
    };
  });

  if (problems.length > 0) throw new Error(problems.join("\n"));
  return rows;
}

export interface ScheduleDiff {
  added: string[];
  changed: { key: string; changes: string[] }[];
  deactivated: string[];
  unchanged: number;
}

/** Rows are never deleted: one missing from the new file is switched off. */
export function diffSchedule(current: ScheduleFileRow[], next: ScheduleFileRow[]): ScheduleDiff {
  const before = new Map(current.map((r) => [doseKey(r), r]));
  const after = new Set(next.map(doseKey));
  const diff: ScheduleDiff = { added: [], changed: [], deactivated: [], unchanged: 0 };

  const fields = (r: ScheduleFileRow) => ({
    earliest_days: r.earliestDays,
    recommended_days: r.recommendedDays,
    latest_days: r.latestDays,
    min_gap_days: r.minGapDays,
    requires: r.requires ? doseKey(r.requires) : null,
    active: r.active ? "yes" : "no",
  });

  for (const row of next) {
    const key = doseKey(row);
    const old = before.get(key);
    if (!old) {
      diff.added.push(key);
      continue;
    }
    const was = fields(old);
    const changes = Object.entries(fields(row))
      .filter(([name, value]) => was[name as keyof typeof was] !== value)
      .map(([name, value]) => `${name}: ${was[name as keyof typeof was] ?? "-"} → ${value ?? "-"}`);
    if (changes.length > 0) diff.changed.push({ key, changes });
    else diff.unchanged++;
  }

  for (const [key, row] of before) {
    if (!after.has(key) && row.active) diff.deactivated.push(key);
  }
  return diff;
}
