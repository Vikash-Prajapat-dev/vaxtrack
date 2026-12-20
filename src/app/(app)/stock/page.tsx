import { getLocale, getTranslations } from "next-intl/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDay, todayInKolkata } from "@/lib/dates";
import { db } from "@/lib/db";
import { requirePage } from "@/server/require-page";
import { recentWastage, stockList } from "@/server/stock";
import { BatchForm } from "./batch-form";
import { WasteForm } from "./waste-form";

export default async function StockPage() {
  await requirePage(["NURSE", "ADMIN"]);
  const t = await getTranslations("stock");
  const [stock, vaccines, wastage, locale] = await Promise.all([
    stockList(db),
    db.vaccine.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    recentWastage(db),
    getLocale(),
  ]);
  const wastable = stock.batches
    .filter((b) => b.remaining > 0)
    .map((b) => ({ id: b.id, label: `${b.vaccineName} · ${b.batchNo} (${b.remaining})` }));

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
          <CardTitle className="text-lg">{t("waste")}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          <WasteForm batches={wastable} />
          {wastage.length > 0 && (
            <ul className="text-muted-foreground flex list-disc flex-col gap-1 pl-5 text-sm">
              {wastage.map((w) => (
                <li key={w.id}>
                  {formatDay(todayInKolkata(w.at), locale)} · {w.batch.vaccine.name} {w.batch.batchNo} ·{" "}
                  {w.qty} · {t(w.reason)}
                  {w.note && ` · ${w.note}`} · {w.recordedBy.name}
                </li>
              ))}
            </ul>
          )}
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
