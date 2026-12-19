import { getTranslations } from "next-intl/server";
import { db } from "@/lib/db";
import { requirePage } from "@/server/require-page";
import { VaccinesManager } from "./vaccines-manager";

export default async function VaccinesPage() {
  await requirePage(["ADMIN"]);
  const t = await getTranslations("vaccines");
  const vaccines = await db.vaccine.findMany({ orderBy: { code: "asc" } });

  return (
    <>
      <h1 className="text-2xl font-semibold">{t("title")}</h1>
      <VaccinesManager vaccines={vaccines} />
    </>
  );
}
