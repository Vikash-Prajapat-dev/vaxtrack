// Catch-up dates and the call history on a child's page.
import { getLocale, getTranslations } from "next-intl/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDay } from "@/lib/dates";
import { db } from "@/lib/db";
import { childCalls } from "@/server/calls";
import type { ChildTimeline } from "@/server/doses";
import { CallForm } from "../../due/call-form";

export async function CatchUp({ data }: { data: ChildTimeline }) {
  if (data.catchUp.length === 0) return null;
  const [t, timeline, locale] = await Promise.all([
    getTranslations("catchUp"),
    getTranslations("timeline"),
    getLocale(),
  ]);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">{t("title")}</CardTitle>
        <p className="text-muted-foreground text-sm">{t("note")}</p>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        <table className="data-table">
          <thead>
            <tr>
              <th>{t("dose")}</th>
              <th>{t("earliest")}</th>
            </tr>
          </thead>
          <tbody>
            {data.catchUp.map((step) => (
              <tr key={step.rowId}>
                <td>{timeline("dose", { vaccine: step.row.vaccineName, number: String(step.row.doseNo) })}</td>
                <td className={step.earliestOn ? "" : "text-destructive"}>
                  {step.earliestOn === null
                    ? t("cannot")
                    : step.earliestOn === data.today
                      ? t("today")
                      : formatDay(step.earliestOn, locale)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}

export async function Calls({ data, canCall }: { data: ChildTimeline; canCall: boolean }) {
  const [t, locale, calls] = await Promise.all([
    getTranslations("calls"),
    getLocale(),
    childCalls(db, data.child.id),
  ]);
  const day = (value: string) => formatDay(value, locale);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">{t("history")}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {calls.length === 0 ? (
          <p className="text-muted-foreground text-sm">{t("none")}</p>
        ) : (
          <ul className="flex list-disc flex-col gap-1 pl-5 text-sm">
            {calls.map((call) => (
              <li key={call.id}>
                {t("last", { date: day(call.on), outcome: t(call.outcome) })} ({call.calledBy})
                {call.nextFollowUp && ` · ${t("next", { date: day(call.nextFollowUp) })}`}
                {call.note && ` · ${call.note}`}
              </li>
            ))}
          </ul>
        )}
        {canCall && data.child.status === "ACTIVE" && <CallForm childId={data.child.id} today={data.today} />}
      </CardContent>
    </Card>
  );
}
