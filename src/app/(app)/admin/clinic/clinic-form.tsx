"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { FormStatus, useApi } from "@/components/use-api";
import type { ClinicSettings } from "@/lib/settings";

export function ClinicForm(props: {
  name: string;
  address: string;
  phone: string;
  settings: ClinicSettings;
}) {
  const t = useTranslations("clinic");
  const common = useTranslations("common");
  const { send, busy, error, saved } = useApi();

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await send("/api/clinic", "PATCH", {
      name: form.get("name"),
      address: form.get("address"),
      phone: form.get("phone"),
      settings: {
        graceDays: Number(form.get("graceDays")),
        lowStockThreshold: Number(form.get("lowStockThreshold")),
        nearExpiryDays: Number(form.get("nearExpiryDays")),
        stockTracking: form.get("stockTracking") === "on",
        repeatGapDays: Number(form.get("repeatGapDays")),
      },
    });
  }

  const number = (
    name: "graceDays" | "lowStockThreshold" | "nearExpiryDays" | "repeatGapDays",
    min: number,
    max: number,
  ) => (
    <Field label={t(name)}>
      <Input name={name} type="number" min={min} max={max} defaultValue={props.settings[name]} required />
    </Field>
  );

  return (
    <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
      <Field label={t("name")}>
        <Input name="name" defaultValue={props.name} required maxLength={100} />
      </Field>
      <Field label={t("phone")}>
        <Input name="phone" defaultValue={props.phone} required maxLength={20} />
      </Field>
      <div className="sm:col-span-2">
        <Field label={t("address")}>
          <Input name="address" defaultValue={props.address} required maxLength={300} />
        </Field>
      </div>
      {number("graceDays", 0, 90)}
      {number("lowStockThreshold", 0, 10000)}
      {number("nearExpiryDays", 1, 365)}
      {number("repeatGapDays", 0, 365)}
      <label className="flex items-center gap-2 text-sm font-medium">
        <input
          name="stockTracking"
          type="checkbox"
          className="accent-primary size-4"
          defaultChecked={props.settings.stockTracking}
        />
        {t("stockTracking")}
      </label>
      <div className="flex items-center gap-4 sm:col-span-2">
        <Button type="submit" disabled={busy}>
          {common("save")}
        </Button>
        <FormStatus error={error} saved={saved} />
      </div>
    </form>
  );
}
