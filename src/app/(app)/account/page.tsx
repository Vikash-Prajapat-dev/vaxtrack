import { getTranslations } from "next-intl/server";
import { Card, CardContent } from "@/components/ui/card";
import { requirePage } from "@/server/require-page";
import { PasswordForm } from "./password-form";

export default async function AccountPage() {
  await requirePage();
  const t = await getTranslations("account");

  return (
    <>
      <h1 className="text-2xl font-semibold">{t("title")}</h1>
      <Card className="max-w-md">
        <CardContent>
          <PasswordForm />
        </CardContent>
      </Card>
    </>
  );
}
