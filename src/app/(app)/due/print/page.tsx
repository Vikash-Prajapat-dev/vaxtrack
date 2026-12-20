// The call list on paper. It carries as little as a caller needs: first names,
// area and phone, never the full address or registration details.
import { getLocale, getTranslations } from "next-intl/server";
import Link from "next/link";
import { formatDay } from "@/lib/dates";
import { db } from "@/lib/db";
import { requirePage } from "@/server/require-page";
import { loadDuePage, type DueSearch } from "../query";
import { PrintButton } from "./print-button";

const PRINT_LIMIT = 300;
const firstName = (name: string) => name.trim().split(/\s+/)[0];

export default async function CallListPrintPage({ searchParams }: { searchParams: Promise<DueSearch> }) {
  await requirePage(["NURSE", "DESK", "DOCTOR"]);
  const [t, timeline, locale, clinic, loaded] = await Promise.all([
    getTranslations("due"),
    getTranslations("timeline"),
    getLocale(),
    db.clinic.findFirst(),
    searchParams.then(loadDuePage),
  ]);
  const { data, list, filterQuery } = loaded;
  const toCall = data[list].filter((child) => child.callState !== "WAITING");
  const day = (value: string) => formatDay(value, locale);

  return (
    <>
      <div className="flex flex-wrap items-center gap-4 print:hidden">
        <PrintButton label={t("printNow")} />
        <Link href={`/due?${new URLSearchParams({ ...filterQuery, list })}`} className="text-primary underline">
          {t("back")}
        </Link>
      </div>
      <div>
        <h1 className="text-xl font-semibold">
          {clinic?.name} · {t(`${list}Tab`, { count: toCall.length })}
        </h1>
        <p className="text-sm">{t("printedOn", { date: day(data.today) })}</p>
        <p className="text-sm">{t("printSkips")}</p>
        {toCall.length > PRINT_LIMIT && (
          <p className="text-destructive text-sm">{t("printLimit", { count: PRINT_LIMIT })}</p>
        )}
      </div>
      <table className="data-table">
        <thead>
          <tr>
            <th>{t("child")}</th>
            <th>{t("guardian")}</th>
            <th>{t("vaccines")}</th>
            <th className="w-1/4">{t("outcomeColumn")}</th>
          </tr>
        </thead>
        <tbody>
          {toCall.slice(0, PRINT_LIMIT).map((child) => (
            <tr key={child.childId} className="break-inside-avoid">
              <td>
                <span className="font-medium">{firstName(child.name)}</span>
                <br />
                {child.area}
              </td>
              <td>
                {firstName(child.guardianName)}
                <br />
                {child.guardianPhone}
              </td>
              <td>
                {child.doses.map((dose) => (
                  <div key={dose.rowId}>
                    {timeline("dose", { vaccine: dose.vaccineName, number: String(dose.doseNo) })} ·{" "}
                    {day(dose.dueOn)}
                  </div>
                ))}
              </td>
              <td />
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
