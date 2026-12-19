import { getTranslations } from "next-intl/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { db } from "@/lib/db";
import { requirePage } from "@/server/require-page";
import { stockList } from "@/server/stock";

export default async function DashboardPage() {
  const user = await requirePage();
  const t = await getTranslations("dashboard");
  const seesStock = user.role === "NURSE" || user.role === "ADMIN";
  const stock = seesStock ? await stockList(db) : null;
  const flagged = stock?.batches.filter((b) => b.remaining > 0 && b.expiryState !== "ok") ?? [];

  return (
    <>
      <h1 className="text-2xl font-semibold">{t("title")}</h1>
      <Card>
        <CardContent className="text-muted-foreground">{t("dueComing")}</CardContent>
      </Card>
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
