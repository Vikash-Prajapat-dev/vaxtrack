import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { LanguageToggle } from "@/components/language-toggle";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { currentUser } from "@/server/current-user";
import { LoginForm } from "./login-form";

export default async function LoginPage() {
  if (await currentUser()) redirect("/dashboard");
  const [app, t] = await Promise.all([getTranslations("app"), getTranslations("login")]);

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-4 px-4">
      <div className="self-end">
        <LanguageToggle />
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="text-primary">{app("name")}</CardTitle>
          <p className="text-muted-foreground text-sm">{t("title")}</p>
        </CardHeader>
        <CardContent>
          <LoginForm />
        </CardContent>
      </Card>
    </main>
  );
}
