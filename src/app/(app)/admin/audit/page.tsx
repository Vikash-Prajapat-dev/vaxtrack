import { getLocale, getTranslations } from "next-intl/server";
import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { CLINIC_TIME_ZONE } from "@/lib/dates";
import { db } from "@/lib/db";
import { auditPage } from "@/server/audit";
import { requirePage } from "@/server/require-page";

export default async function AuditLogPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  await requirePage(["ADMIN"]);
  const [t, locale, data] = await Promise.all([
    getTranslations("audit"),
    getLocale(),
    searchParams.then((s) => auditPage(db, Number(s.page))),
  ]);
  const when = new Intl.DateTimeFormat(`${locale}-IN`, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: CLINIC_TIME_ZONE,
  });

  return (
    <>
      <h1 className="text-2xl font-semibold">{t("title")}</h1>
      <Card>
        <CardContent className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>{t("when")}</th>
                <th>{t("who")}</th>
                <th>{t("action")}</th>
                <th>{t("record")}</th>
                <th>{t("details")}</th>
              </tr>
            </thead>
            <tbody>
              {data.entries.map((e) => (
                <tr key={e.id}>
                  <td className="whitespace-nowrap">{when.format(new Date(e.at))}</td>
                  <td>{e.actor ?? "–"}</td>
                  <td>{e.action}</td>
                  <td>
                    {e.entity === "child" && e.entityId ? (
                      <Link className="text-primary underline" href={`/children/${e.entityId}`}>
                        {e.entity}
                      </Link>
                    ) : (
                      e.entity
                    )}
                  </td>
                  <td className="text-muted-foreground max-w-xs text-xs break-all">
                    {JSON.stringify(e.meta) === "{}" ? "" : JSON.stringify(e.meta)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
      <div className="flex items-center gap-4 text-sm">
        {data.page > 1 && (
          <Link className="text-primary underline" href={`/admin/audit?page=${data.page - 1}`}>
            {t("newer")}
          </Link>
        )}
        <span>{t("pageOf", { page: data.page, pages: data.pages })}</span>
        {data.page < data.pages && (
          <Link className="text-primary underline" href={`/admin/audit?page=${data.page + 1}`}>
            {t("older")}
          </Link>
        )}
      </div>
    </>
  );
}
