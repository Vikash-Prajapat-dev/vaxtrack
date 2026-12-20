import { getLocale, getTranslations } from "next-intl/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { db } from "@/lib/db";
import { requirePage } from "@/server/require-page";
import { defaulterCount, dosesByMonth, report, type ReportKind } from "@/server/reports";

export default async function ReportsPage() {
  await requirePage(["DOCTOR", "ADMIN"]);
  const [t, stock, timeline, locale, months, defaulters, coverage, dropout, wastage] =
    await Promise.all([
      getTranslations("reports"),
      getTranslations("stock"),
      getTranslations("timeline"),
      getLocale(),
      dosesByMonth(db),
      defaulterCount(db),
      report(db, "coverage"),
      report(db, "dropout"),
      report(db, "wastage"),
    ]);
  if (coverage.kind !== "coverage" || dropout.kind !== "dropout" || wastage.kind !== "wastage") {
    throw new Error("Reports came back in the wrong order");
  }

  const monthName = (month: string) =>
    new Intl.DateTimeFormat(`${locale}-IN`, { month: "short", year: "numeric", timeZone: "UTC" }).format(
      new Date(`${month}-01T00:00:00Z`),
    );
  const percent = (value: number | null) => (value === null ? "–" : `${value}%`);
  const csvLink = (kind: ReportKind) => (
    <a className="text-primary text-sm underline" href={`/api/reports/${kind}?format=csv`}>
      {t("csv")}
    </a>
  );

  return (
    <>
      <h1 className="text-2xl font-semibold">{t("title")}</h1>
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-4">
          <p>
            <span className="text-3xl font-semibold">{defaulters}</span>{" "}
            <span className="text-muted-foreground">{t("defaulters")}</span>
          </p>
          <a className="text-primary text-sm underline" href="/api/export/doses.csv">
            {t("allDoses")}
          </a>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">{t("months")}</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>{t("month")}</th>
                <th>{t("givenHere")}</th>
                <th>{t("givenElsewhere")}</th>
              </tr>
            </thead>
            <tbody>
              {months.map((m) => (
                <tr key={m.month}>
                  <td>{monthName(m.month)}</td>
                  <td>{m.here}</td>
                  <td>{m.elsewhere}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">{t("coverage")}</CardTitle>
          <p className="text-muted-foreground text-sm">{t("coverageNote", { count: coverage.children })}</p>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>{t("dose")}</th>
                <th>{t("eligible")}</th>
                <th>{t("covered")}</th>
                <th>%</th>
              </tr>
            </thead>
            <tbody>
              {coverage.rows.map((r) => (
                <tr key={r.rowId}>
                  <td>{timeline("dose", { vaccine: r.vaccineName, number: String(r.doseNo) })}</td>
                  <td>{r.eligible}</td>
                  <td>{r.covered}</td>
                  <td className="font-medium">{percent(r.percent)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {csvLink("coverage")}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">{t("dropout")}</CardTitle>
          <p className="text-muted-foreground text-sm">{t("dropoutNote")}</p>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>{t("course")}</th>
                <th>{t("started")}</th>
                <th>{t("finished")}</th>
                <th>{t("dropoutPercent")}</th>
              </tr>
            </thead>
            <tbody>
              {dropout.rows.map((r) => (
                <tr key={r.lastRowId}>
                  <td>{t("courseName", { vaccine: r.vaccineName, first: r.firstDose, last: r.lastDose })}</td>
                  <td>{r.started}</td>
                  <td>{r.finished}</td>
                  <td className="font-medium">{percent(r.percent)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {csvLink("dropout")}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">{t("wastage")}</CardTitle>
          <p className="text-muted-foreground text-sm">{t("wastageNote")}</p>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>{stock("vaccine")}</th>
                <th>{stock("received")}</th>
                <th>{stock("used")}</th>
                <th>{stock("wasted")}</th>
                <th>%</th>
              </tr>
            </thead>
            <tbody>
              {wastage.rows.map((r) => (
                <tr key={r.vaccineName}>
                  <td>{r.vaccineName}</td>
                  <td>{r.received}</td>
                  <td>{r.used}</td>
                  <td>{r.wasted}</td>
                  <td className="font-medium">{percent(r.percent)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {wastage.reasons.length > 0 && (
            <p className="text-sm">
              {wastage.reasons.map((r) => `${stock(r.reason)}: ${r.qty}`).join(" · ")}
            </p>
          )}
          {csvLink("wastage")}
        </CardContent>
      </Card>
    </>
  );
}
