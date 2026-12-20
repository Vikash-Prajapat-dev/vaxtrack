import { getLocale, getTranslations } from "next-intl/server";
import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { formatDay } from "@/lib/dates";
import { db } from "@/lib/db";
import { retentionList } from "@/server/privacy";
import { requirePage } from "@/server/require-page";
import { AnonymiseForm } from "./anonymise-form";

const SHOWN = 100;

export default async function RetentionPage() {
  await requirePage(["ADMIN"]);
  const [t, locale, data] = await Promise.all([
    getTranslations("privacy"),
    getLocale(),
    retentionList(db),
  ]);

  return (
    <>
      <h1 className="text-2xl font-semibold">{t("title")}</h1>
      <p className="text-sm">{t("explain", { years: data.years })}</p>
      <p className="text-destructive text-sm">{t("warning")}</p>
      <Card>
        <CardContent className="overflow-x-auto">
          {data.children.length === 0 ? (
            <p className="text-muted-foreground">{t("empty")}</p>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>{t("child")}</th>
                  <th>{t("why")}</th>
                  <th>{t("lastActivity")}</th>
                  <th>{t("confirm")}</th>
                </tr>
              </thead>
              <tbody>
                {data.children.slice(0, SHOWN).map((child) => (
                  <tr key={child.id}>
                    <td>
                      <Link className="text-primary underline" href={`/children/${child.id}`}>
                        {child.name}
                      </Link>
                      <br />
                      {child.regNo}
                    </td>
                    <td>{t(child.reason)}</td>
                    <td>{formatDay(child.lastActivity, locale)}</td>
                    <td>
                      <AnonymiseForm childId={child.id} regNo={child.regNo} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </>
  );
}
