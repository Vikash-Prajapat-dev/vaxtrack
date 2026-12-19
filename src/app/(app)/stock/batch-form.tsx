"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/input";
import { FormStatus, useApi } from "@/components/use-api";

export function BatchForm({
  vaccines,
  today,
}: {
  vaccines: { id: string; name: string }[];
  today: string;
}) {
  const t = useTranslations("stock");
  const { send, busy, error, saved } = useApi();

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const form = new FormData(element);
    const ok = await send("/api/batches", "POST", {
      vaccineId: form.get("vaccineId"),
      batchNo: form.get("batchNo"),
      expiry: form.get("expiry"),
      qtyReceived: Number(form.get("qtyReceived")),
    });
    if (ok) element.reset();
  }

  return (
    <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
      <Field label={t("vaccine")}>
        <Select name="vaccineId" required defaultValue="">
          <option value="" disabled>
            {t("choose")}
          </option>
          {vaccines.map((v) => (
            <option key={v.id} value={v.id}>
              {v.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={t("batch")}>
        <Input name="batchNo" required maxLength={50} />
      </Field>
      <Field label={t("expiry")}>
        <Input name="expiry" type="date" min={today} required />
      </Field>
      <Field label={t("received")}>
        <Input name="qtyReceived" type="number" min={1} max={100000} required />
      </Field>
      <div className="flex items-center gap-4 sm:col-span-2">
        <Button type="submit" disabled={busy}>
          {t("add")}
        </Button>
        <FormStatus error={error} saved={saved} />
      </div>
    </form>
  );
}
