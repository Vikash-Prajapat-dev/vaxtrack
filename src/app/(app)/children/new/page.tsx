import { getTranslations } from "next-intl/server";
import { Card, CardContent } from "@/components/ui/card";
import { todayInKolkata } from "@/lib/dates";
import { requirePage } from "@/server/require-page";
import { ChildForm } from "../child-form";

export default async function NewChildPage() {
  await requirePage();
  const t = await getTranslations("children");

  return (
    <>
      <h1 className="text-2xl font-semibold">{t("register")}</h1>
      <Card>
        <CardContent>
          <ChildForm today={todayInKolkata()} />
        </CardContent>
      </Card>
    </>
  );
}
