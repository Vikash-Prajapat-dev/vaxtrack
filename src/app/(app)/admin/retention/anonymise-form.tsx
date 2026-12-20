"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormStatus, useApi } from "@/components/use-api";

export function AnonymiseForm({ childId, regNo }: { childId: string; regNo: string }) {
  const t = useTranslations("privacy");
  const { send, busy, error, saved } = useApi();

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const confirmRegNo = new FormData(event.currentTarget).get("confirmRegNo");
    void send("/api/admin/retention", "POST", { childId, confirmRegNo });
  }

  return (
    <form onSubmit={submit} className="flex flex-wrap items-center gap-2">
      <Input name="confirmRegNo" required className="w-36" aria-label={t("typeRegNo", { regNo })} placeholder={regNo} />
      <Button type="submit" variant="outline" disabled={busy}>
        {t("anonymise")}
      </Button>
      <FormStatus error={error} saved={saved} />
    </form>
  );
}
