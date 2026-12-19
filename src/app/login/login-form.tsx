"use client";

import { signIn } from "next-auth/react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { FormStatus } from "@/components/use-api";

export function LoginForm() {
  const t = useTranslations("login");
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const result = await signIn("credentials", {
        phone: form.get("phone"),
        password: form.get("password"),
        redirect: false,
      });
      if (result?.error) {
        setError(t(result.code === "locked" ? "locked" : "invalid"));
        setBusy(false);
        return;
      }
      router.push("/dashboard");
      router.refresh();
    } catch {
      setError(t("failed"));
      setBusy(false);
    }
  }

  return (
    // method="post" keeps the password out of the URL if scripts have not loaded.
    <form method="post" onSubmit={submit} className="flex flex-col gap-4">
      <Field label={t("phone")}>
        <Input name="phone" type="tel" inputMode="numeric" autoComplete="username" required />
      </Field>
      <Field label={t("password")}>
        <Input name="password" type="password" autoComplete="current-password" required />
      </Field>
      <FormStatus error={error} saved={false} />
      <Button type="submit" disabled={busy}>
        {t("submit")}
      </Button>
    </form>
  );
}
