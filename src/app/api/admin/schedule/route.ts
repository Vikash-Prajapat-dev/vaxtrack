import { db } from "@/lib/db";
import { scheduleToCsv } from "@/lib/schedule-csv";
import { apiRoute } from "@/server/api";
import { currentSchedule } from "@/server/schedule";

export const GET = apiRoute(["ADMIN", "DOCTOR"], async () => {
  return new Response(scheduleToCsv(await currentSchedule(db)), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="schedule.csv"',
    },
  });
});
