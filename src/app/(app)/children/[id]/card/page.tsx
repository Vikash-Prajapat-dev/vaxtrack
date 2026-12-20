// The vaccination card the family keeps, on A5, in English or Hindi.
import { getLocale, getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { formatDay } from "@/lib/dates";
import { db } from "@/lib/db";
import { childTimeline } from "@/server/doses";
import { requirePage } from "@/server/require-page";
import { PrintButton } from "../../../due/print/print-button";

// Tight enough that the whole schedule fits on one A5 sheet.
const PRINT_CSS = `
@page { size: A5; margin: 8mm; }
@media print {
  main { padding: 0 !important; gap: 0 !important; }
  article { gap: 4px !important; max-width: none !important; }
  article header h1 { font-size: 11pt !important; }
  article header p, article dl { font-size: 8pt !important; line-height: 1.25 !important; }
  article table { font-size: 7pt !important; line-height: 1.2 !important; }
  article td, article th { padding: 0 3px !important; }
  article > p { font-size: 7pt !important; }
}`;

export default async function CardPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ lang?: string }>;
}) {
  await requirePage(["NURSE", "DOCTOR", "DESK"]);
  const [{ id }, { lang }, screenLocale] = await Promise.all([params, searchParams, getLocale()]);
  const locale = lang === "en" || lang === "hi" ? lang : screenLocale;

  const child = await db.child.findUnique({ where: { id } });
  if (!child) notFound();
  const [data, clinic, t, screen] = await Promise.all([
    childTimeline(db, id),
    db.clinic.findFirst(),
    getTranslations({ locale, namespace: "card" }),
    getTranslations("card"),
  ]);
  const day = (value: string) => formatDay(value, locale);
  const label = (row: { vaccineName: string; doseNo: number }) =>
    t("dose", { vaccine: row.vaccineName, number: String(row.doseNo) });

  return (
    <>
      <style>{PRINT_CSS}</style>
      <div className="flex flex-wrap items-center gap-4 print:hidden">
        <PrintButton label={screen("print")} />
        <Link className="text-primary underline" href="?lang=en">
          English
        </Link>
        <Link className="text-primary underline" href="?lang=hi">
          हिन्दी
        </Link>
        <Link className="text-primary underline" href={`/children/${id}`}>
          {screen("back")}
        </Link>
      </div>
      <article lang={locale} className="mx-auto flex w-full max-w-xl flex-col gap-3 print:max-w-none print:text-[9pt]">
        <header className="border-b pb-2">
          <h1 className="text-lg font-semibold">{t("title")}</h1>
          <p className="text-sm print:text-[9pt]">
            {clinic?.name} · {clinic?.address} · {clinic?.phone}
          </p>
        </header>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm print:text-[9pt]">
          {[
            [t("name"), data.child.name],
            [t("regNo"), data.child.regNo],
            [t("dob"), day(data.child.dob)],
            [t("sex"), t(child.sex)],
            [t("guardian"), child.guardianName],
            [t("phone"), child.guardianPhone],
          ].map(([term, value]) => (
            <div key={term} className="flex gap-1">
              <dt className="text-muted-foreground">{term}:</dt>
              <dd className="font-medium">{value}</dd>
            </div>
          ))}
        </dl>
        <table className="w-full border-collapse text-left text-xs print:text-[8pt] [&_td]:border [&_td]:px-1 [&_td]:py-0.5 [&_th]:border [&_th]:px-1 [&_th]:py-0.5">
          <thead>
            <tr>
              <th>{t("vaccine")}</th>
              <th>{t("due")}</th>
              <th>{t("given")}</th>
              <th>{t("batch")}</th>
              <th className="w-1/5">{t("signature")}</th>
            </tr>
          </thead>
          <tbody>
            {data.entries.map((entry) => {
              const given = entry.doses.filter((d) => d.valid);
              const due =
                entry.status === "DONE"
                  ? ""
                  : entry.status === "MISSED"
                    ? t("missed")
                    : entry.dueOn
                      ? day(entry.dueOn)
                      : entry.waitingFor
                        ? t("after", { dose: label(entry.waitingFor) })
                        : "";
              return (
                <tr key={entry.rowId} className="break-inside-avoid">
                  <td>{label(entry.row)}</td>
                  <td>{due}</td>
                  <td>{given.map((d) => day(d.givenOn)).join(", ")}</td>
                  <td>{given.map((d) => d.batchNo ?? "").join(", ")}</td>
                  <td />
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="text-xs print:text-[8pt]">{t("note")}</p>
      </article>
    </>
  );
}
