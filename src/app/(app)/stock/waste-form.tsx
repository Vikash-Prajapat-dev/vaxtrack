"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/input";
import { FormStatus, useApi } from "@/components/use-api";
import { WASTE_REASONS } from "@/lib/stock";

export function WasteForm({ batches }: { batches: { id: string; label: string }[] }) {
  const t = useTranslations("stock");
  const { send, busy, error, saved } = useApi();

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const form = new FormData(element);
    const ok = await send(`/api/batches/${form.get("batchId")}/wastage`, "POST", {
      qty: Number(form.get("qty")),
      reason: form.get("reason"),
      note: form.get("note"),
    });
    if (ok) element.reset();
  }

  return (
    <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
      <Field label={t("batch")}>
        <Select name="batchId" required defaultValue="">
          <option value="" disabled>
            {t("chooseBatch")}
          </option>
          {batches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.label}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={t("wasteQty")}>
        <Input name="qty" type="number" min={1} max={100000} required />
      </Field>
      <Field label={t("wasteReason")}>
        <Select name="reason" required defaultValue="">
          <option value="" disabled>
            {t("chooseReason")}
          </option>
          {WASTE_REASONS.map((reason) => (
            <option key={reason} value={reason}>
              {t(reason)}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={t("wasteNote")}>
        <Input name="note" maxLength={500} />
      </Field>
      <div className="flex items-center gap-4 sm:col-span-2">
        <Button type="submit" disabled={busy}>
          {t("recordWaste")}
        </Button>
        <FormStatus error={error} saved={saved} />
      </div>
    </form>
  );
}
