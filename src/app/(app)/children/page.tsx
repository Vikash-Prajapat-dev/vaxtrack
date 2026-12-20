import { getLocale, getTranslations } from "next-intl/server";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ageOf, formatDay, todayInKolkata } from "@/lib/dates";
import { db } from "@/lib/db";
import { requirePage } from "@/server/require-page";
import { SEARCH_LIMIT, searchChildren } from "@/server/children";

export default async function ChildrenPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; optedOut?: string }>;
}) {
  const user = await requirePage();
  const { q = "", optedOut } = await searchParams;
  const showOptedOut = user.role === "ADMIN" && optedOut === "1";
  const [t, age, locale, children] = await Promise.all([
    getTranslations("children"),
    getTranslations("age"),
    getLocale(),
    searchChildren(db, user, { q, status: showOptedOut ? "OPTED_OUT" : undefined }),
  ]);
  const today = todayInKolkata();

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">{t("title")}</h1>
        <Link href="/children/new" className="text-primary font-medium underline">
          {t("register")}
        </Link>
      </div>
      <form className="flex flex-wrap items-center gap-3" role="search">
        <Input name="q" defaultValue={q} aria-label={t("search")} placeholder={t("search")} className="max-w-md" />
        {user.role === "ADMIN" && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="optedOut" value="1" defaultChecked={showOptedOut} className="accent-primary size-4" />
            {t("showOptedOut")}
          </label>
        )}
        <Button type="submit">{t("searchButton")}</Button>
      </form>
      <Card>
        <CardContent className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                {["regNo", "name", "age", "guardianName", "guardianPhone", "area"].map((k) => (
                  <th key={k}>{t(k)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {children.map((child) => {
                const { unit, count } = ageOf(child.dob, today);
                return (
                  <tr key={child.id}>
                    <td className="whitespace-nowrap">{child.regNo}</td>
                    <td>
                      <Link href={`/children/${child.id}`} className="text-primary font-medium underline">
                        {child.name}
                      </Link>
                      {child.status !== "ACTIVE" && (
                        <span className="text-muted-foreground"> ({t(child.status)})</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap" title={formatDay(child.dob, locale)}>
                      {age(unit, { count })}
                    </td>
                    <td>{child.guardianName}</td>
                    <td>{child.guardianPhone}</td>
                    <td>{child.area}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {children.length === 0 && <p className="text-muted-foreground mt-2">{t("empty")}</p>}
          {children.length === SEARCH_LIMIT && (
            <p className="text-muted-foreground mt-2 text-sm">{t("limit", { count: SEARCH_LIMIT })}</p>
          )}
        </CardContent>
      </Card>
    </>
  );
}
