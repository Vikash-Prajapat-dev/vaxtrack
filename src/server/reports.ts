// Reports, worked out from the records when asked. Nothing is stored.
import type { PrismaClient } from "@prisma/client";
import { coverage, dropout, type CoverageChild, type CoverageRule } from "@/lib/coverage";
import { toCsv } from "@/lib/csv";
import { todayInKolkata } from "@/lib/dates";
import { assessDoses, isValidDose } from "@/lib/schedule";
import { readSettings } from "@/lib/settings";
import { audit } from "./audit";
import { loadRows, toRule, type Row } from "./doses";
import { dueList, standingDoses } from "./due";

export const REPORT_KINDS = ["coverage", "dropout", "wastage"] as const;
export type ReportKind = (typeof REPORT_KINDS)[number];
export const isReportKind = (value: string): value is ReportKind =>
  (REPORT_KINDS as readonly string[]).includes(value);

const label = (row: Row) => ({ vaccineName: row.vaccine.name, doseNo: row.doseNo });

/** Active children with the doses that count, plus the rules to judge them by. */
async function coverageData(db: PrismaClient) {
  const [clinic, rows, children, doses] = await Promise.all([
    db.clinic.findFirst(),
    loadRows(db),
    db.child.findMany({ where: { status: "ACTIVE" }, select: { id: true, dob: true } }),
    standingDoses(db),
  ]);
  const settings = readSettings(clinic?.settings);
  const scheduleRules = rows.map(toRule);
  const rules: CoverageRule[] = rows
    .map((row) => ({ ...toRule(row), vaccineId: row.vaccineId }))
    .sort((a, b) => a.recommendedDays - b.recommendedDays);

  const counted: CoverageChild[] = children.map((child) => {
    const dob = child.dob.toISOString().slice(0, 10);
    const given = doses.get(child.id) ?? [];
    const issues = assessDoses(dob, scheduleRules, given, settings.repeatGapDays);
    return {
      dob,
      givenRowIds: new Set(given.filter((d) => isValidDose(issues.get(d.id)!)).map((d) => d.rowId)),
    };
  });
  const byId = new Map(rows.map((row) => [row.id, row]));
  return { rules, children: counted, graceDays: settings.graceDays, byId };
}

async function coverageReport(db: PrismaClient, today: string) {
  const { rules, children, graceDays, byId } = await coverageData(db);
  return {
    kind: "coverage" as const,
    children: children.length,
    rows: coverage(rules, children, today, graceDays).map((c) => ({
      ...label(byId.get(c.rowId)!),
      ...c,
    })),
  };
}

async function dropoutReport(db: PrismaClient, today: string) {
  const { rules, children, graceDays, byId } = await coverageData(db);
  return {
    kind: "dropout" as const,
    rows: dropout(rules, children, today, graceDays).map((d) => ({
      vaccineName: byId.get(d.firstRowId)!.vaccine.name,
      firstDose: byId.get(d.firstRowId)!.doseNo,
      lastDose: byId.get(d.lastRowId)!.doseNo,
      ...d,
    })),
  };
}

async function wastageReport(db: PrismaClient) {
  const [batches, reasons] = await Promise.all([
    db.batch.findMany({
      include: {
        vaccine: true,
        _count: { select: { doses: { where: { correction: { is: null }, cancelled: false } } } },
      },
    }),
    db.wastage.groupBy({ by: ["reason"], _sum: { qty: true } }),
  ]);

  const totals = new Map<string, { vaccineName: string; received: number; used: number; wasted: number }>();
  for (const batch of batches) {
    const total = totals.get(batch.vaccineId) ?? {
      vaccineName: batch.vaccine.name,
      received: 0,
      used: 0,
      wasted: 0,
    };
    total.received += batch.qtyReceived;
    total.used += batch._count.doses;
    total.wasted += batch.qtyWasted;
    totals.set(batch.vaccineId, total);
  }

  return {
    kind: "wastage" as const,
    rows: [...totals.values()]
      .sort((a, b) => a.vaccineName.localeCompare(b.vaccineName))
      .map((t) => ({
        ...t,
        // Wasted as a share of the doses drawn from stock.
        percent: t.used + t.wasted === 0 ? null : Math.round((t.wasted / (t.used + t.wasted)) * 100),
      })),
    reasons: reasons.map((r) => ({ reason: r.reason, qty: r._sum.qty ?? 0 })),
  };
}

export async function report(db: PrismaClient, kind: ReportKind, today: string = todayInKolkata()) {
  if (kind === "coverage") return coverageReport(db, today);
  if (kind === "dropout") return dropoutReport(db, today);
  return wastageReport(db);
}

export type Report = Awaited<ReturnType<typeof report>>;

export function reportCsv(data: Report): string {
  if (data.kind === "coverage") {
    return toCsv([
      ["vaccine", "dose", "eligible", "covered", "percent"],
      ...data.rows.map((r) => [r.vaccineName, r.doseNo, r.eligible, r.covered, r.percent]),
    ]);
  }
  if (data.kind === "dropout") {
    return toCsv([
      ["vaccine", "first_dose", "last_dose", "started", "finished", "dropout_percent"],
      ...data.rows.map((r) => [r.vaccineName, r.firstDose, r.lastDose, r.started, r.finished, r.percent]),
    ]);
  }
  return toCsv([
    ["vaccine", "received", "used", "wasted", "wastage_percent"],
    ...data.rows.map((r) => [r.vaccineName, r.received, r.used, r.wasted, r.percent]),
  ]);
}

const MONTHS = 12;

/** Doses given in each of the last twelve months, oldest first. */
export async function dosesByMonth(db: PrismaClient, today: string = todayInKolkata()) {
  const [year, month] = today.split("-").map(Number) as [number, number];
  const months = Array.from({ length: MONTHS }, (_, i) =>
    new Date(Date.UTC(year, month - MONTHS + i, 1)).toISOString().slice(0, 7),
  );
  const counts = await db.$queryRaw<{ month: string; elsewhere: boolean; n: number }[]>`
    SELECT to_char(d.given_on, 'YYYY-MM') AS month, d.given_elsewhere AS elsewhere,
      count(*)::int AS n
    FROM dose d
    WHERE NOT d.cancelled AND d.given_on >= ${`${months[0]}-01`}::date
      AND NOT EXISTS (SELECT 1 FROM dose x WHERE x.corrects_dose_id = d.id)
    GROUP BY 1, 2`;
  const count = (key: string, elsewhere: boolean) =>
    counts.find((c) => c.month === key && c.elsewhere === elsewhere)?.n ?? 0;
  return months.map((key) => ({ month: key, here: count(key, false), elsewhere: count(key, true) }));
}

/** Children with at least one overdue dose. */
export async function defaulterCount(db: PrismaClient, today: string = todayInKolkata()) {
  return (await dueList(db, {}, today)).overdue.length;
}

/** Every dose that stands, for children who have not opted out. */
export async function dosesCsv(db: PrismaClient, actor: { id: string; ip: string | null }) {
  const [doses, rows, settingsRow] = await Promise.all([
    db.dose.findMany({
      where: { cancelled: false, correction: { is: null }, child: { status: { not: "OPTED_OUT" } } },
      include: {
        child: { select: { regNo: true, name: true, dob: true } },
        batch: { select: { batchNo: true, expiry: true } },
        givenBy: { select: { name: true } },
      },
      orderBy: [{ givenOn: "asc" }, { createdAt: "asc" }],
    }),
    loadRows(db),
    db.clinic.findFirst(),
  ]);
  const settings = readSettings(settingsRow?.settings);
  const rules = rows.map(toRule);
  const rowById = new Map(rows.map((row) => [row.id, row]));
  const day = (date: Date) => date.toISOString().slice(0, 10);

  const byChild = new Map<string, typeof doses>();
  for (const dose of doses) {
    const list = byChild.get(dose.childId);
    if (list) list.push(dose);
    else byChild.set(dose.childId, [dose]);
  }
  const invalid = new Set<string>();
  for (const list of byChild.values()) {
    const given = list.map((d) => ({ id: d.id, rowId: d.scheduleRowId, givenOn: day(d.givenOn) }));
    for (const [id, issues] of assessDoses(day(list[0]!.child.dob), rules, given, settings.repeatGapDays)) {
      if (!isValidDose(issues)) invalid.add(id);
    }
  }

  const csv = toCsv([
    ["reg_no", "name", "dob", "vaccine", "dose", "given_on", "batch", "expiry", "site", "given_by", "given_elsewhere", "valid"],
    ...doses.map((d) => {
      const row = rowById.get(d.scheduleRowId)!;
      return [
        d.child.regNo,
        d.child.name,
        day(d.child.dob),
        row.vaccine.name,
        row.doseNo,
        day(d.givenOn),
        d.batch?.batchNo ?? null,
        d.batch ? day(d.batch.expiry) : null,
        d.site,
        d.givenElsewhere ? null : d.givenBy.name,
        d.givenElsewhere ? "yes" : "no",
        invalid.has(d.id) ? "no" : "yes",
      ];
    }),
  ]);
  await audit(db, {
    actorUserId: actor.id,
    action: "export.doses",
    entity: "dose",
    ip: actor.ip,
    meta: { rows: doses.length },
  });
  return csv;
}

/** The leading mark makes Excel read the file as UTF-8, so Hindi names survive. */
export function csvResponse(filename: string, csv: string): Response {
  return new Response(`\uFEFF${csv}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
