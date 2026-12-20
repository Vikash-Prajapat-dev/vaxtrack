"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/input";
import { FormStatus, useApi } from "@/components/use-api";
import { CHILD_STATUSES, SEXES } from "@/lib/validation";

export interface ChildValues {
  id: string;
  name: string;
  dob: string;
  sex: string;
  guardianName: string;
  guardianPhone: string;
  area: string;
  abhaNumber: string | null;
  birthWeightGrams: number | null;
  status: string;
}

/** Registers a new child, or edits one when `child` is given. */
export function ChildForm({ child, today }: { child?: ChildValues; today: string }) {
  const t = useTranslations("children");
  const common = useTranslations("common");
  const router = useRouter();
  const { send, busy, error, saved } = useApi();

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (name: string) => String(form.get(name) ?? "");
    const weight = text("birthWeightGrams");
    const values = {
      name: text("name"),
      dob: text("dob"),
      sex: text("sex"),
      guardianName: text("guardianName"),
      guardianPhone: text("guardianPhone"),
      area: text("area"),
      abhaNumber: text("abhaNumber"),
      birthWeightGrams: weight ? Number(weight) : null,
    };
    if (child) {
      await send("/api/children", "PATCH", { ...values, id: child.id, status: text("status") });
      return;
    }
    const created = await send<{ id: string }>("/api/children", "POST", {
      ...values,
      consent: form.get("consent") === "on",
    });
    if (created) router.push(`/children/${created.id}`);
  }

  return (
    <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
      <Field label={t("name")}>
        <Input name="name" defaultValue={child?.name} required maxLength={100} />
      </Field>
      <Field label={t("dob")}>
        <Input name="dob" type="date" defaultValue={child?.dob} max={today} required />
      </Field>
      <Field label={t("sex")}>
        <Select name="sex" defaultValue={child?.sex ?? ""} required>
          <option value="" disabled />
          {SEXES.map((sex) => (
            <option key={sex} value={sex}>
              {t(sex)}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={t("area")}>
        <Input name="area" defaultValue={child?.area} required maxLength={100} />
      </Field>
      <Field label={t("guardianName")}>
        <Input name="guardianName" defaultValue={child?.guardianName} required maxLength={100} />
      </Field>
      <Field label={t("guardianPhone")}>
        <Input name="guardianPhone" type="tel" defaultValue={child?.guardianPhone} required maxLength={20} />
      </Field>
      <Field label={t("abhaNumber")}>
        <Input name="abhaNumber" inputMode="numeric" defaultValue={child?.abhaNumber ?? ""} maxLength={20} />
      </Field>
      <Field label={t("birthWeight")}>
        <Input name="birthWeightGrams" type="number" min={300} max={7000} defaultValue={child?.birthWeightGrams ?? ""} />
      </Field>
      {child ? (
        <div className="flex flex-col gap-1.5 sm:col-span-2">
          <Field label={t("status")}>
            <Select name="status" defaultValue={child.status}>
              {CHILD_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {t(status)}
                </option>
              ))}
            </Select>
          </Field>
          <p className="text-muted-foreground text-sm">{t("statusNote")}</p>
        </div>
      ) : (
        <label className="flex items-start gap-3 text-sm sm:col-span-2">
          <input name="consent" type="checkbox" required className="accent-primary mt-0.5 size-4 shrink-0" />
          {t("consent")}
        </label>
      )}
      <div className="flex items-center gap-4 sm:col-span-2">
        <Button type="submit" disabled={busy}>
          {child ? common("save") : t("register")}
        </Button>
        <FormStatus error={error} saved={saved} />
      </div>
    </form>
  );
}
