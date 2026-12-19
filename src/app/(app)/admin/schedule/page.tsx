import { getTranslations } from "next-intl/server";
import { Card, CardContent } from "@/components/ui/card";
import { db } from "@/lib/db";
import { doseKey } from "@/lib/schedule-file";
import { requirePage } from "@/server/require-page";
import { currentSchedule } from "@/server/schedule";
import { ScheduleImport } from "./schedule-import";

export default async function SchedulePage() {
  const user = await requirePage(["ADMIN", "DOCTOR"]);
  const t = await getTranslations("schedule");
  const rows = await currentSchedule(db);
  const columns = ["dose", "earliest", "recommended", "latest", "minGap", "requires", "status"];

  return (
    <>
      <h1 className="text-2xl font-semibold">{t("title")}</h1>
      <p className="bg-muted rounded-lg p-3 text-sm">{t("warning")}</p>
      <Card>
        <CardContent className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                {columns.map((c) => (
                  <th key={c}>{t(c)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={doseKey(r)} className={r.active ? "" : "text-muted-foreground"}>
                  <td className="font-medium">{doseKey(r)}</td>
                  <td>{r.earliestDays}</td>
                  <td>{r.recommendedDays}</td>
                  <td>{r.latestDays ?? "-"}</td>
                  <td>{r.minGapDays ?? "-"}</td>
                  <td>{r.requires ? doseKey(r.requires) : "-"}</td>
                  <td>{t(r.active ? "on" : "off")}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-4">
            <a href="/api/admin/schedule" className="text-primary text-sm font-medium underline">
              {t("download")}
            </a>
          </p>
        </CardContent>
      </Card>
      {user.role === "ADMIN" && <ScheduleImport />}
    </>
  );
}
