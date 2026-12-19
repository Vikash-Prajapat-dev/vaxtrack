"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/input";
import { FormStatus, useApi } from "@/components/use-api";

interface VaccineRow {
  id: string;
  code: string;
  name: string;
  route: string;
  notes: string | null;
}

export function VaccinesManager({ vaccines }: { vaccines: VaccineRow[] }) {
  const t = useTranslations("vaccines");
  const common = useTranslations("common");
  const { send, busy, error, saved, reset } = useApi();
  const [editing, setEditing] = useState<VaccineRow | null>(null);

  function edit(vaccine: VaccineRow | null) {
    reset();
    setEditing(vaccine);
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const form = new FormData(element);
    const base = { name: form.get("name"), route: form.get("route"), notes: form.get("notes") };
    const ok = editing
      ? await send(`/api/admin/vaccines/${editing.id}`, "PATCH", base)
      : await send("/api/admin/vaccines", "POST", { ...base, code: form.get("code") });
    if (ok) {
      element.reset();
      setEditing(null);
    }
  }

  return (
    <>
      <Card>
        <CardContent className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>{t("code")}</th>
                <th>{t("name")}</th>
                <th>{t("route")}</th>
                <th>{t("notes")}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {vaccines.map((v) => (
                <tr key={v.id}>
                  <td className="font-medium">{v.code}</td>
                  <td>{v.name}</td>
                  <td>{v.route}</td>
                  <td className="text-muted-foreground">{v.notes}</td>
                  <td>
                    <Button variant="outline" onClick={() => edit(v)}>
                      {common("edit")}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">
            {editing ? t("editVaccine", { code: editing.code }) : t("add")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form key={editing?.id ?? "new"} onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
            <Field label={t("code")}>
              <Input
                name="code"
                defaultValue={editing?.code}
                disabled={Boolean(editing)}
                required
                maxLength={16}
              />
            </Field>
            <Field label={t("name")}>
              <Input name="name" defaultValue={editing?.name} required maxLength={100} />
            </Field>
            <Field label={t("route")}>
              <Input name="route" defaultValue={editing?.route} required maxLength={100} />
            </Field>
            <Field label={t("notes")}>
              <Input name="notes" defaultValue={editing?.notes ?? ""} maxLength={500} />
            </Field>
            <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
              <Button type="submit" disabled={busy}>
                {editing ? common("save") : t("add")}
              </Button>
              {editing && (
                <Button variant="outline" onClick={() => edit(null)}>
                  {common("cancel")}
                </Button>
              )}
              <FormStatus error={error} saved={saved} />
            </div>
          </form>
        </CardContent>
      </Card>
    </>
  );
}
