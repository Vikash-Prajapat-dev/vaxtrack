import { getLocale, getTranslations } from "next-intl/server";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/input";
import { formatDay } from "@/lib/dates";
import { db } from "@/lib/db";
import { requirePage } from "@/server/require-page";
import { CallForm } from "./call-form";
import { loadDuePage, type DueSearch } from "./query";

const PAGE_SIZE = 50;

export default async function DuePage({ searchParams }: { searchParams: Promise<DueSearch> }) {
  const user = await requirePage(["NURSE", "DESK", "DOCTOR"]);
  const search = await searchParams;
  const [t, c, timeline, locale, loaded, vaccines, areas] = await Promise.all([
    getTranslations("due"),
    getTranslations("calls"),
    getTranslations("timeline"),
    getLocale(),
    loadDuePage(search),
    db.vaccine.findMany({
      where: { scheduleRows: { some: { active: true } } },
      orderBy: { name: "asc" },
    }),
    // groupBy, not distinct: distinct fetches every child and drops repeats here.
    db.child.groupBy({ by: ["area"], where: { status: "ACTIVE" }, orderBy: { area: "asc" } }),
  ]);
  const { data, list, error, filterQuery } = loaded;
  const day = (value: string) => formatDay(value, locale);
  const canCall = user.role === "DESK" || user.role === "NURSE";

  const children = data[list];
  const pages = Math.max(1, Math.ceil(children.length / PAGE_SIZE));
  const page = Math.min(pages, Math.max(1, Number(search.page) || 1));
  const shown = children.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const href = (params: Record<string, string>) =>
    `/due?${new URLSearchParams({ ...filterQuery, list, ...params })}`;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">{t("title")}</h1>
        <Link
          href={`/due/print?${new URLSearchParams({ ...filterQuery, list })}`}
          className="text-primary font-medium underline"
        >
          {t("print")}
        </Link>
      </div>
      <form className="grid items-end gap-3 sm:grid-cols-5">
        <input type="hidden" name="list" value={list} />
        <Field label={t("vaccine")}>
          <Select name="vaccine" defaultValue={filterQuery.vaccine ?? ""}>
            <option value="">{t("all")}</option>
            {vaccines.map((v) => (
              <option key={v.id} value={v.code}>
                {v.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("area")}>
          <Select name="area" defaultValue={filterQuery.area ?? ""}>
            <option value="">{t("all")}</option>
            {areas.map(({ area }) => (
              <option key={area} value={area}>
                {area}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("from")}>
          <Input name="from" type="date" defaultValue={data.from} />
        </Field>
        <Field label={t("to")}>
          <Input name="to" type="date" defaultValue={data.to} />
        </Field>
        <Button type="submit">{t("show")}</Button>
      </form>
      {error && (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      )}
      <nav className="flex gap-6 border-b">
        {(["overdue", "due"] as const).map((key) => (
          <Link
            key={key}
            href={href({ list: key })}
            aria-current={key === list ? "page" : undefined}
            className={`pb-2 font-medium ${key === list ? "border-primary text-primary border-b-2" : "text-muted-foreground"}`}
          >
            {t(`${key}Tab`, { count: data[key].length })}
          </Link>
        ))}
      </nav>
      <Card>
        <CardContent>
          {children.length === 0 && <p className="text-muted-foreground">{t("empty")}</p>}
          <ul className="flex flex-col divide-y">
            {shown.map((child) => (
              <li key={child.childId} className="flex flex-col gap-2 py-4">
                <div className="flex flex-wrap items-baseline gap-x-3">
                  <Link href={`/children/${child.childId}`} className="text-primary font-medium underline">
                    {child.name}
                  </Link>
                  <span className="text-muted-foreground text-sm">
                    {child.regNo} · {child.area}
                  </span>
                  <span
                    className={`text-sm font-medium ${child.callState === "FOLLOW_UP" ? "text-destructive" : "text-muted-foreground"}`}
                  >
                    {c(child.callState, {
                      date: child.lastCall?.nextFollowUp ? day(child.lastCall.nextFollowUp) : "",
                    })}
                  </span>
                </div>
                <p className="text-sm">
                  {child.guardianName} ·{" "}
                  <a href={`tel:${child.guardianPhone}`} className="underline">
                    {child.guardianPhone}
                  </a>
                </p>
                <ul className="text-sm">
                  {child.doses.map((dose) => (
                    <li key={dose.rowId}>
                      {timeline("dose", { vaccine: dose.vaccineName, number: String(dose.doseNo) })} ·{" "}
                      {day(dose.dueOn)}
                    </li>
                  ))}
                </ul>
                {child.lastCall && (
                  <p className="text-muted-foreground text-sm">
                    {c("last", { date: day(child.lastCall.on), outcome: c(child.lastCall.outcome) })}
                    {child.lastCall.note && ` · ${child.lastCall.note}`}
                  </p>
                )}
                {canCall && <CallForm childId={child.childId} today={data.today} />}
              </li>
            ))}
          </ul>
          {pages > 1 && (
            <div className="flex flex-wrap items-center gap-4 pt-4 text-sm">
              <span>{t("shown", { shown: shown.length, total: children.length })}</span>
              {page > 1 && (
                <Link href={href({ page: String(page - 1) })} className="text-primary underline">
                  {t("previous")}
                </Link>
              )}
              {page < pages && (
                <Link href={href({ page: String(page + 1) })} className="text-primary underline">
                  {t("next")}
                </Link>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </>
  );
}
