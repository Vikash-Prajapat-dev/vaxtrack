import { getTranslations } from "next-intl/server";
import { Card, CardContent } from "@/components/ui/card";
import { db } from "@/lib/db";
import { readSettings } from "@/lib/settings";
import { requirePage } from "@/server/require-page";
import { ClinicForm } from "./clinic-form";

export default async function ClinicPage() {
  await requirePage(["ADMIN"]);
  const t = await getTranslations("clinic");
  const clinic = await db.clinic.findFirst();

  return (
    <>
      <h1 className="text-2xl font-semibold">{t("title")}</h1>
      <Card>
        <CardContent>
          {clinic ? (
            <ClinicForm
              name={clinic.name}
              address={clinic.address}
              phone={clinic.phone}
              settings={readSettings(clinic.settings)}
            />
          ) : (
            <p>{t("missing")}</p>
          )}
        </CardContent>
      </Card>
    </>
  );
}
