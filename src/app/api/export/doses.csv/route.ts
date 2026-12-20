import { db } from "@/lib/db";
import { apiRoute } from "@/server/api";
import { csvResponse, dosesCsv } from "@/server/reports";

export const GET = apiRoute(["DOCTOR", "ADMIN"], async ({ user, ip }) =>
  csvResponse("doses.csv", await dosesCsv(db, { id: user.id, ip })),
);
