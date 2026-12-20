import { getLocale, getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ageOf, formatDay, todayInKolkata } from "@/lib/dates";
import { db } from "@/lib/db";
import type { DoseStatus } from "@/lib/schedule";
import { requirePage } from "@/server/require-page";
import { childTimeline, type ChildTimeline } from "@/server/doses";
import { stockList } from "@/server/stock";
import { ChildForm } from "../child-form";
import { DoseEntryActions, RecordDose, type RowOption } from "./dose-actions";
import { Calls, CatchUp } from "./follow-up";

const BADGE: Record<DoseStatus, string> = {
  DONE: "bg-primary text-primary-foreground",
  DUE: "bg-amber-100 text-amber-900",
  OVERDUE: "bg-destructive text-white",
  NOT_YET_DUE: "bg-muted text-muted-foreground",
  MISSED: "border text-muted-foreground",
};

export default async function ChildPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePage();
  const { id } = await params;
  const child = await db.child.findUnique({ where: { id } });
  if (!child) notFound();

  // The admin keeps the register but does not see clinical records.
  const data = user.role === "ADMIN" ? null : await childTimeline(db, id);
  const [t, age, locale] = await Promise.all([
    getTranslations("children"),
    getTranslations("age"),
    getLocale(),
  ]);
  const today = todayInKolkata();
  const dob = child.dob.toISOString().slice(0, 10);
  const { unit, count } = ageOf(dob, today);
  const canEdit = !child.anonymised && (child.status !== "OPTED_OUT" || user.role === "ADMIN");

  const details: [string, string][] = [
    [t("dob"), `${formatDay(dob, locale)} (${age(unit, { count })})`],
    [t("sex"), t(child.sex)],
    [t("guardianName"), child.guardianName],
    [t("guardianPhone"), child.guardianPhone],
    [t("area"), child.area],
    ...(child.abhaNumber ? [[t("abhaNumber"), child.abhaNumber] as [string, string]] : []),
    ...(child.birthWeightGrams ? [[t("birthWeight"), String(child.birthWeightGrams)] as [string, string]] : []),
  ];

  return (
    <>
      <div>
        <h1 className="text-2xl font-semibold">{child.name}</h1>
        <p className="text-muted-foreground text-sm">
          {child.regNo}
          {child.status !== "ACTIVE" && ` · ${t(child.status)}`}
        </p>
        <p className="flex gap-4 pt-2 text-sm">
          {data && !child.anonymised && (
            <Link className="text-primary underline" href={`/children/${child.id}/card`}>
              {t("card")}
            </Link>
          )}
          {(user.role === "ADMIN" || user.role === "DOCTOR") && (
            <a className="text-primary underline" href={`/api/children/${child.id}/export`}>
              {t("download")}
            </a>
          )}
        </p>
      </div>
      <Card>
        <CardContent className="flex flex-col gap-4">
          <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
            {details.map(([label, value]) => (
              <div key={label}>
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="font-medium">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="text-muted-foreground text-sm">
            {t("consented", { date: formatDay(todayInKolkata(child.consentAt), locale) })}
          </p>
          {canEdit && (
            <details>
              <summary className="text-primary cursor-pointer text-sm font-medium">{t("editDetails")}</summary>
              <div className="pt-4">
                <ChildForm
                  today={today}
                  child={{
                    id: child.id,
                    name: child.name,
                    dob,
                    sex: child.sex,
                    guardianName: child.guardianName,
                    guardianPhone: child.guardianPhone,
                    area: child.area,
                    abhaNumber: child.abhaNumber,
                    birthWeightGrams: child.birthWeightGrams,
                    status: child.status,
                  }}
                />
              </div>
            </details>
          )}
        </CardContent>
      </Card>
      {data && (
        <>
          <Timeline data={data} role={user.role} />
          <CatchUp data={data} />
          <Calls data={data} canCall={user.role === "DESK" || user.role === "NURSE"} />
        </>
      )}
    </>
  );
}

async function Timeline({ data, role }: { data: ChildTimeline; role: string }) {
  const [t, f, locale, stock] = await Promise.all([
    getTranslations("timeline"),
    getTranslations("doseForm"),
    getLocale(),
    stockList(db),
  ]);
  const day = (value: string) => formatDay(value, locale);
  const label = (row: { vaccineName: string; doseNo: number }) =>
    t("dose", { vaccine: row.vaccineName, number: String(row.doseNo) });

  const { child, today } = data;
  const canRecord = (role === "NURSE" || role === "DOCTOR") && child.status === "ACTIVE";
  const rows: RowOption[] = data.entries.map((e) => ({
    id: e.row.id,
    vaccineId: e.row.vaccineId,
    route: e.row.route,
    label: label(e.row),
  }));
  const context = { batches: stock.batches, stockTracking: stock.tracking, dob: child.dob, today };

  function when(entry: ChildTimeline["entries"][number]) {
    if (entry.status === "DUE" || entry.status === "OVERDUE") {
      return t("dueSince", { date: day(entry.dueOn!) });
    }
    if (entry.status === "MISSED") return t("lastDay", { date: day(entry.lastDayOn!) });
    if (entry.status === "NOT_YET_DUE") {
      return entry.waitingFor
        ? t("after", { dose: label(entry.waitingFor) })
        : t("from", { date: day(entry.eligibleOn!) });
    }
    return "";
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">{t("title")}</CardTitle>
        <p className="text-muted-foreground text-sm">{t("suggestion")}</p>
      </CardHeader>
      <CardContent>
        <ul className="flex flex-col divide-y">
          {data.entries.map((entry, index) => (
            <li key={entry.rowId} className="flex flex-col gap-2 py-3">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="font-medium">{rows[index]!.label}</span>
                <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${BADGE[entry.status]}`}>
                  {t(entry.status)}
                </span>
                <span className="text-muted-foreground text-sm">{when(entry)}</span>
              </div>
              {entry.doses.map((dose) => (
                <div key={dose.id} className="flex flex-col gap-2 border-l-2 pl-3 text-sm">
                  <p>
                    {t("given", { date: day(dose.givenOn) })}
                    {" · "}
                    {dose.givenElsewhere
                      ? t("elsewhere")
                      : [
                          dose.batchNo && t("batch", { batch: dose.batchNo, date: day(dose.expiry!) }),
                          f(dose.site),
                          t("givenBy", { name: dose.givenBy }),
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                    {dose.notes && ` · ${dose.notes}`}
                  </p>
                  {!dose.valid && (
                    <p className="text-destructive font-medium">
                      {t("invalid")}: {dose.issues.filter((i) => i !== "AFTER_LATEST").map((i) => t(i)).join(", ")}
                    </p>
                  )}
                  {dose.valid && dose.issues.includes("AFTER_LATEST") && <p>{t("AFTER_LATEST")}</p>}
                  {dose.events.map((event) => (
                    <p key={event.id} className="text-destructive">
                      {f(event.severity)}: {event.description} ({event.reportedBy},{" "}
                      {day(todayInKolkata(new Date(event.at)))})
                    </p>
                  ))}
                  {(role === "NURSE" || role === "DOCTOR") && (
                    <DoseEntryActions
                      dose={dose}
                      rows={rows}
                      canCorrect={role === "DOCTOR"}
                      canNote
                      context={context}
                    />
                  )}
                </div>
              ))}
              {canRecord && (
                <RecordDose
                  childId={child.id}
                  row={rows[index]!}
                  open={entry.status !== "DONE"}
                  context={context}
                />
              )}
            </li>
          ))}
        </ul>
        {data.history.length > 0 && (
          <section className="mt-4 border-t pt-4">
            <h2 className="font-semibold">{t("history")}</h2>
            <ul className="text-muted-foreground mt-2 flex list-disc flex-col gap-1 pl-5 text-sm">
              {data.history.map((item) => (
                <li key={item.id}>
                  {t(item.cancelled ? "cancelled" : "replaced", {
                    dose: label(item.was.row),
                    date: day(item.was.givenOn),
                    reason: item.reason,
                  })}
                </li>
              ))}
            </ul>
          </section>
        )}
      </CardContent>
    </Card>
  );
}
