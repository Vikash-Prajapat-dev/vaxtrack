import { getTranslations } from "next-intl/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { todayInKolkata } from "@/lib/dates";
import { db } from "@/lib/db";
import { requirePage } from "@/server/require-page";
import { stockList } from "@/server/stock";
import { BatchForm } from "./batch-form";

export default async function StockPage() {
  await requirePage(["NURSE", "ADMIN"]);
  const t = await getTranslations("stock");
  const [stock, vaccines] = await Promise.all([
    stockList(db),
    db.vaccine.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);

  return (
    <>
      <h1 className="text-2xl font-semibold">{t("title")}</h1>
      {!stock.tracking && <p className="bg-muted rounded-lg p-3 text-sm">{t("trackingOff")}</p>}
      <Card>
        <CardContent className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                {["vaccine", "batch", "expiry", "received", "used", "wasted", "remaining"].map((k) => (
                  <th key={k}>{t(k)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {stock.batches.map((b) => (
                <tr key={b.id}>
                  <td>{b.vaccineName}</td>
                  <td>{b.batchNo}</td>
                  <td className={b.expiryState === "ok" ? "" : "text-destructive font-medium"}>
                    {b.expiry}
                    {b.expiryState !== "ok" && ` (${t(b.expiryState)})`}
                  </td>
                  <td>{b.qtyReceived}</td>
                  <td>{b.used}</td>
                  <td>{b.qtyWasted}</td>
                  <td className="font-medium">{b.remaining}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {stock.batches.length === 0 && <p className="text-muted-foreground mt-2">{t("empty")}</p>}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">{t("add")}</CardTitle>
        </CardHeader>
        <CardContent>
          <BatchForm vaccines={vaccines} today={todayInKolkata()} />
        </CardContent>
      </Card>
    </>
  );
}
