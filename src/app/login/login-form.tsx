"use client";

import { signIn } from "next-auth/react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { FormStatus } from "@/components/use-api";

export function LoginForm({
  demo,
  password: demoPassword,
}: {
  /** One-click sign-ins, offered only in the demo. */
  demo: { phone: string; label: string }[];
  password: string;
}) {
  const t = useTranslations("login");
  const d = useTranslations("demo");
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function logIn(phone: string, password: string) {
    setBusy(true);
    setError(null);
    try {
      const result = await signIn("credentials", { phone, password, redirect: false });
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

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void logIn(String(form.get("phone")), String(form.get("password")));
  }

  return (
    <div className="flex flex-col gap-4">
      {/* method="post" keeps the password out of the URL if scripts have not loaded. */}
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
      {demo.length > 0 && (
        <div className="flex flex-col gap-2 border-t pt-4">
          <p className="text-sm font-medium">{d("signInAs")}</p>
          <div className="grid grid-cols-2 gap-2">
            {demo.map((account) => (
              <Button
                key={account.phone}
                variant="outline"
                disabled={busy}
                onClick={() => void logIn(account.phone, demoPassword)}
              >
                {account.label}
              </Button>
            ))}
          </div>
          <p className="text-muted-foreground text-xs">{d("reset")}</p>
        </div>
      )}
    </div>
  );
}
