import { getLocale, getTranslations } from "next-intl/server";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDay } from "@/lib/dates";
import { db } from "@/lib/db";
import { recentAdverseEvents } from "@/server/doses";
import { requirePage } from "@/server/require-page";
import { stockList } from "@/server/stock";

export default async function DashboardPage() {
  const user = await requirePage();
  const [t, severity, locale] = await Promise.all([
    getTranslations("dashboard"),
    getTranslations("doseForm"),
    getLocale(),
  ]);
  const reactions = user.role === "DOCTOR" ? await recentAdverseEvents(db) : null;
  const seesStock = user.role === "NURSE" || user.role === "ADMIN";
  const stock = seesStock ? await stockList(db) : null;
  const flagged = stock?.batches.filter((b) => b.remaining > 0 && b.expiryState !== "ok") ?? [];

  return (
    <>
      <h1 className="text-2xl font-semibold">{t("title")}</h1>
      <Card>
        <CardContent className="flex flex-col gap-3">
          <p className="text-muted-foreground">{t("dueComing")}</p>
          <p className="flex flex-wrap gap-x-6 gap-y-2 font-medium">
            <Link href="/children" className="text-primary underline">
              {t("findChild")}
            </Link>
            <Link href="/children/new" className="text-primary underline">
              {t("register")}
            </Link>
          </p>
        </CardContent>
      </Card>
      {reactions && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">{t("reactions")}</CardTitle>
          </CardHeader>
          <CardContent>
            {reactions.length === 0 ? (
              <p className="text-muted-foreground">{t("noReactions")}</p>
            ) : (
              <ul className="flex list-disc flex-col gap-1 pl-5">
                {reactions.map((r) => (
                  <li key={r.id}>
                    <Link href={`/children/${r.childId}`} className="text-primary underline">
                      {r.childName}
                    </Link>
                    : {r.vaccineName}, {severity(r.severity)}, {formatDay(r.on, locale)}. {r.description}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      )}
      {stock?.tracking && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">{t("stockWarnings")}</CardTitle>
          </CardHeader>
          <CardContent>
            {stock.lowStock.length === 0 && flagged.length === 0 ? (
              <p className="text-muted-foreground">{t("noWarnings")}</p>
            ) : (
              <ul className="flex list-disc flex-col gap-1 pl-5">
                {stock.lowStock.map((v) => (
                  <li key={v.vaccineId}>{t("low", { vaccine: v.vaccineName, count: v.usable })}</li>
                ))}
                {flagged.map((b) => (
                  <li key={b.id} className={b.expiryState === "expired" ? "text-destructive" : ""}>
                    {t(b.expiryState === "expired" ? "expired" : "nearExpiry", {
                      vaccine: b.vaccineName,
                      batch: b.batchNo,
                      date: b.expiry,
                    })}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      )}
    </>
  );
}
