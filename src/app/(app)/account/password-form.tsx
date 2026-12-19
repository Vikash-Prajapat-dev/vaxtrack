"use client";

import { signOut } from "next-auth/react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { FormStatus, useApi } from "@/components/use-api";

export function PasswordForm() {
  const t = useTranslations("account");
  const { send, busy, error } = useApi();

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const ok = await send("/api/account/password", "POST", {
      currentPassword: form.get("currentPassword"),
      newPassword: form.get("newPassword"),
    });
    // The old session is no longer valid.
    if (ok) await signOut({ redirectTo: "/login" });
  }

  return (
    <form method="post" onSubmit={submit} className="flex flex-col gap-4">
      <Field label={t("current")}>
        <Input name="currentPassword" type="password" autoComplete="current-password" required />
      </Field>
      <Field label={t("new")}>
        <Input name="newPassword" type="password" autoComplete="new-password" minLength={10} required />
      </Field>
      <p className="text-muted-foreground text-sm">{t("note")}</p>
      <FormStatus error={error} saved={false} />
      <Button type="submit" disabled={busy}>
        {t("submit")}
      </Button>
    </form>
  );
}
