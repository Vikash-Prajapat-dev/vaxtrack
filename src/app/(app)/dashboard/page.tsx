import { getLocale, getTranslations } from "next-intl/server";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDay } from "@/lib/dates";
import { db } from "@/lib/db";
import { recentAdverseEvents } from "@/server/doses";
import { dueList } from "@/server/due";
import { requirePage } from "@/server/require-page";
import { stockList } from "@/server/stock";

export default async function DashboardPage() {
  const user = await requirePage();
  const [t, severity, timeline, locale] = await Promise.all([
    getTranslations("dashboard"),
    getTranslations("doseForm"),
    getTranslations("timeline"),
    getLocale(),
  ]);
  // The due list is not part of the admin's job.
  const due = user.role === "ADMIN" ? null : await dueList(db, {});
  const followUps = due
    ? new Set(
        [...due.overdue, ...due.due].filter((c) => c.callState === "FOLLOW_UP").map((c) => c.childId),
      ).size
    : 0;
  const counts: [string, number, string][] | null = due && [
    ["dueCount", due.due.length, "/due?list=due"],
    ["overdueCount", due.overdue.length, "/due?list=overdue"],
    ["followUpCount", followUps, "/due?list=overdue"],
  ];
  const reactions = user.role === "DOCTOR" ? await recentAdverseEvents(db) : null;
  const seesStock = user.role === "NURSE" || user.role === "ADMIN";
  const stock = seesStock ? await stockList(db) : null;
  const flagged = stock?.batches.filter((b) => b.remaining > 0 && b.expiryState !== "ok") ?? [];

  return (
    <>
      <h1 className="text-2xl font-semibold">{t("title")}</h1>
      {counts && (
        <div className="grid gap-4 sm:grid-cols-3">
          {counts.map(([label, count, href]) => (
            <Link key={label} href={href} className="hover:border-primary rounded-xl border p-4 shadow-sm">
              <span className="block text-3xl font-semibold">{count}</span>
              <span className="text-muted-foreground text-sm">{t(label)}</span>
            </Link>
          ))}
        </div>
      )}
      {user.role === "DOCTOR" && due && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">{t("repeats")}</CardTitle>
          </CardHeader>
          <CardContent>
            {due.repeats.length === 0 ? (
              <p className="text-muted-foreground">{t("noRepeats")}</p>
            ) : (
              <ul className="flex list-disc flex-col gap-1 pl-5">
                {due.repeats.slice(0, 20).map((child) => (
                  <li key={child.childId}>
                    <Link href={`/children/${child.childId}`} className="text-primary underline">
                      {child.name}
                    </Link>
                    : {child.doses.map((d) => timeline("dose", { vaccine: d.vaccineName, number: String(d.doseNo) })).join("; ")}
                  </li>
                ))}
                {due.repeats.length > 20 && <li>{t("more", { count: due.repeats.length - 20 })}</li>}
              </ul>
            )}
          </CardContent>
        </Card>
      )}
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
