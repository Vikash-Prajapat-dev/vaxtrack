import { db } from "@/lib/db";
import { apiRoute } from "@/server/api";
import { exportChild } from "@/server/privacy";

export const GET = apiRoute(["ADMIN", "DOCTOR"], async ({ user, ip, params }) => {
  const data = await exportChild(db, { id: user.id, ip }, params.id!);
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${data.child.regNo}.json"`,
      "Cache-Control": "no-store",
    },
  });
});
