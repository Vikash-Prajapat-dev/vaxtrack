// The session-day sheet: who is expected on a date, on A4.
import { getLocale, getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { formatDay, todayInKolkata } from "@/lib/dates";
import { db } from "@/lib/db";
import { sessionList } from "@/server/due";
import { requirePage } from "@/server/require-page";
import { PrintButton } from "../due/print/print-button";

export default async function SessionPage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  await requirePage(["NURSE", "DESK", "DOCTOR"]);
  const [t, due, timeline, locale, clinic, asked] = await Promise.all([
    getTranslations("session"),
    getTranslations("due"),
    getTranslations("timeline"),
    getLocale(),
    db.clinic.findFirst(),
    searchParams,
  ]);
  const today = todayInKolkata();
  // Anything that is not a later date means today.
  const date = /^\d{4}-\d{2}-\d{2}$/.test(asked.date ?? "") && asked.date! > today ? asked.date! : today;
  const children = await sessionList(db, date);

  return (
    <>
      <style>{"@page { size: A4; margin: 12mm; }"}</style>
      <form className="flex flex-wrap items-end gap-4 print:hidden">
        <Field label={t("date")}>
          <Input type="date" name="date" defaultValue={date} min={today} required />
        </Field>
        <Button type="submit" variant="outline">
          {due("show")}
        </Button>
        <PrintButton label={due("printNow")} />
      </form>
      <div>
        <h1 className="text-xl font-semibold">
          {clinic?.name} · {t("title")} · {formatDay(date, locale)}
        </h1>
        <p className="text-sm">{t("expected", { count: children.length })}</p>
        <p className="text-sm">{t("privacy")}</p>
      </div>
      {children.length > 0 && (
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>{due("child")}</th>
                <th>{due("guardian")}</th>
                <th>{t("vaccines")}</th>
                <th>{t("came")}</th>
              </tr>
            </thead>
            <tbody>
              {children.map((child) => (
                <tr key={child.childId} className="break-inside-avoid">
                  <td>
                    <span className="font-medium">{child.name}</span>
                    <br />
                    {child.regNo} · {child.area}
                  </td>
                  <td>
                    {child.guardianName}
                    <br />
                    {child.guardianPhone}
                  </td>
                  <td>
                    {child.doses.map((dose) => (
                      <div key={dose.rowId}>
                        {timeline("dose", { vaccine: dose.vaccineName, number: String(dose.doseNo) })}
                      </div>
                    ))}
                  </td>
                  <td className="w-16">☐</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
