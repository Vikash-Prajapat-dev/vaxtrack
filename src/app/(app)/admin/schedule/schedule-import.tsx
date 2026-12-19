"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FormStatus, useApi } from "@/components/use-api";
import type { ImportResult } from "@/server/schedule";

type Source = { source: "seed" } | { source: "csv"; csv: string };

export function ScheduleImport() {
  const t = useTranslations("schedule");
  const common = useTranslations("common");
  const { send, busy, error, saved, reset } = useApi();
  const [preview, setPreview] = useState<{ source: Source; result: ImportResult } | null>(null);

  async function run(source: Source, apply: boolean) {
    const result = await send<ImportResult>("/api/admin/schedule/import", "POST", { ...source, apply });
    setPreview(result && !apply ? { source, result } : null);
  }

  function cancel() {
    reset();
    setPreview(null);
  }

  async function chooseFile(event: React.ChangeEvent<HTMLInputElement>) {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;
    const csv = await file.text();
    input.value = ""; // so that the same file can be chosen again after a fix
    await run({ source: "csv", csv }, false);
  }

  const diff = preview?.result.diff;
  const nothing =
    diff &&
    !preview.result.newVaccines.length &&
    !diff.added.length &&
    !diff.changed.length &&
    !diff.deactivated.length;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">{t("import")}</CardTitle>
        <p className="text-muted-foreground text-sm">{t("importHelp")}</p>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-4">
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            {t("csvFile")}
            <input type="file" accept=".csv,text/csv" onChange={chooseFile} disabled={busy} />
          </label>
          <Button variant="outline" disabled={busy} onClick={() => run({ source: "seed" }, false)}>
            {t("fromSeed")}
          </Button>
        </div>
        <FormStatus error={error} saved={saved && !preview} />
        {preview && diff && (
          <div className="bg-muted flex flex-col gap-2 rounded-lg p-4 text-sm">
            <h2 className="font-semibold">{t("preview")}</h2>
            {nothing && <p>{t("noChanges")}</p>}
            {preview.result.newVaccines.length > 0 && (
              <p>{t("newVaccines", { list: preview.result.newVaccines.join(", ") })}</p>
            )}
            {diff.added.length > 0 && <p>{t("added", { list: diff.added.join(", ") })}</p>}
            {diff.deactivated.length > 0 && (
              <p>{t("deactivated", { list: diff.deactivated.join(", ") })}</p>
            )}
            {diff.changed.length > 0 && (
              <ul className="list-disc pl-5">
                {diff.changed.map((c) => (
                  <li key={c.key}>
                    <strong>{c.key}</strong>: {c.changes.join("; ")}
                  </li>
                ))}
              </ul>
            )}
            <p>{t("unchanged", { count: diff.unchanged })}</p>
            <div className="flex gap-2">
              {!nothing && (
                <Button disabled={busy} onClick={() => run(preview.source, true)}>
                  {t("apply")}
                </Button>
              )}
              <Button variant="outline" onClick={cancel}>
                {common("cancel")}
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
