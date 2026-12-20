"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/input";
import { FormStatus, useApi } from "@/components/use-api";
import { formatDay } from "@/lib/dates";
import { SEVERITIES, SITES } from "@/lib/validation";

export interface RowOption {
  id: string;
  vaccineId: string;
  route: string;
  label: string;
}

export interface BatchOption {
  id: string;
  vaccineId: string;
  batchNo: string;
  expiry: string;
  remaining: number;
}

export interface RecordedDose {
  id: string;
  scheduleRowId: string;
  givenOn: string;
  batchId: string | null;
  site: string;
  notes: string | null;
  givenElsewhere: boolean;
}

interface Context {
  batches: BatchOption[];
  stockTracking: boolean;
  dob: string;
  today: string;
}

interface SaveResult {
  valid: boolean;
  warnings: string[];
}

function defaultSite(route: string) {
  if (route === "Oral") return "Oral";
  return route === "Intradermal" || route === "Subcutaneous" ? "Right upper arm" : "Left thigh";
}

/** Date, batch, site and notes: shared by recording and correcting. */
function DoseFields({ row, dose, context }: { row: RowOption; dose?: RecordedDose; context: Context }) {
  const t = useTranslations("doseForm");
  const locale = useLocale();
  const [givenOn, setGivenOn] = useState(dose?.givenOn ?? context.today);
  const [elsewhere, setElsewhere] = useState(dose?.givenElsewhere ?? false);

  // Batches of this vaccine that had not expired on the chosen date.
  const usable = context.batches.filter(
    (b) => b.vaccineId === row.vaccineId && (b.expiry >= givenOn || b.id === dose?.batchId),
  );
  const firstInStock = usable.find((b) => b.remaining > 0);
  const sameVaccineBatch = usable.some((b) => b.id === dose?.batchId) ? dose?.batchId : undefined;

  return (
    <>
      <label className="flex items-center gap-2 text-sm sm:col-span-2">
        <input
          name="givenElsewhere"
          type="checkbox"
          className="accent-primary size-4 shrink-0"
          checked={elsewhere}
          onChange={(e) => setElsewhere(e.target.checked)}
        />
        {t("elsewhere")}
      </label>
      <Field label={t("date")}>
        <Input
          name="givenOn"
          type="date"
          required
          min={context.dob}
          max={context.today}
          value={givenOn}
          onChange={(e) => setGivenOn(e.target.value)}
        />
      </Field>
      {!elsewhere && (
        <Field label={t("batch")}>
          <Select
            key={`${row.id} ${givenOn}`}
            name="batchId"
            required={context.stockTracking}
            defaultValue={sameVaccineBatch ?? firstInStock?.id ?? ""}
          >
            <option value="">{context.stockTracking ? t("chooseBatch") : t("noBatch")}</option>
            {usable.map((b) => (
              <option key={b.id} value={b.id}>
                {t("batchOption", { batch: b.batchNo, date: formatDay(b.expiry, locale), left: b.remaining })}
              </option>
            ))}
          </Select>
          {context.stockTracking && usable.length === 0 && (
            <span className="text-destructive font-normal">{t("noBatches")}</span>
          )}
        </Field>
      )}
      <Field label={t("site")}>
        <Select
          key={`${row.id} ${elsewhere}`}
          name="site"
          defaultValue={dose?.site ?? (elsewhere ? "Not known" : defaultSite(row.route))}
        >
          {SITES.map((site) => (
            <option key={site} value={site}>
              {t(site)}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={t("notes")}>
        <Input name="notes" maxLength={500} defaultValue={dose?.notes ?? ""} />
      </Field>
    </>
  );
}

function doseValues(form: FormData) {
  return {
    givenOn: form.get("givenOn"),
    batchId: form.get("batchId") || null,
    site: form.get("site"),
    notes: form.get("notes"),
    givenElsewhere: form.get("givenElsewhere") === "on",
  };
}

function ResultNote({ result }: { result: SaveResult | null }) {
  const t = useTranslations("doseForm");
  if (!result) return null;
  return (
    <>
      {!result.valid && (
        <p role="alert" className="text-destructive text-sm font-medium">
          {t("savedInvalid")}
        </p>
      )}
      {result.warnings.includes("STOCK_NEGATIVE") && (
        <p role="alert" className="text-destructive text-sm">
          {t("savedStock")}
        </p>
      )}
    </>
  );
}

/** `open` is false once the dose is done; any warning from saving stays visible. */
export function RecordDose({
  childId,
  row,
  open,
  context,
}: {
  childId: string;
  row: RowOption;
  open: boolean;
  context: Context;
}) {
  const t = useTranslations("timeline");
  const common = useTranslations("common");
  const { send, busy, error } = useApi();
  const [editing, setEditing] = useState(false);
  const [result, setResult] = useState<SaveResult | null>(null);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const saved = await send<SaveResult>(`/api/children/${childId}/doses`, "POST", {
      ...doseValues(new FormData(event.currentTarget)),
      scheduleRowId: row.id,
    });
    if (saved) {
      setResult(saved);
      setEditing(false);
    }
  }

  return (
    <>
      <ResultNote result={result} />
      {open && !editing && (
        <Button variant="outline" className="self-start" onClick={() => setEditing(true)}>
          {t("record")}
        </Button>
      )}
      {open && editing && (
        <form onSubmit={submit} className="bg-muted grid gap-3 rounded-lg p-3 sm:grid-cols-2">
          <DoseFields row={row} context={context} />
          <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
            <Button type="submit" disabled={busy}>
              {common("save")}
            </Button>
            <Button variant="outline" onClick={() => setEditing(false)}>
              {common("cancel")}
            </Button>
            <FormStatus error={error} saved={false} />
          </div>
        </form>
      )}
    </>
  );
}

/** Buttons under a recorded dose: correct it (doctor) or note a reaction. */
export function DoseEntryActions({
  dose,
  rows,
  canCorrect,
  canNote,
  context,
}: {
  dose: RecordedDose;
  rows: RowOption[];
  canCorrect: boolean;
  canNote: boolean;
  context: Context;
}) {
  const t = useTranslations("timeline");
  const f = useTranslations("doseForm");
  const common = useTranslations("common");
  const { send, busy, error, reset } = useApi();
  const [open, setOpen] = useState<"correct" | "reaction" | null>(null);
  const [cancel, setCancel] = useState(false);
  const [rowId, setRowId] = useState(dose.scheduleRowId);
  const row = rows.find((r) => r.id === rowId)!;

  function show(next: "correct" | "reaction" | null) {
    reset();
    setOpen(next);
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const saved =
      open === "reaction"
        ? await send(`/api/doses/${dose.id}/adverse-events`, "POST", {
            severity: form.get("severity"),
            description: form.get("description"),
          })
        : await send(`/api/doses/${dose.id}/correct`, "POST", {
            reason: form.get("reason"),
            cancel,
            ...(!cancel && { ...doseValues(form), scheduleRowId: rowId }),
          });
    if (saved) setOpen(null);
  }

  return (
    <>
      <div className="flex flex-wrap gap-2">
        {canCorrect && (
          <Button variant="outline" onClick={() => show("correct")}>
            {t("correct")}
          </Button>
        )}
        {canNote && (
          <Button variant="outline" onClick={() => show("reaction")}>
            {t("reaction")}
          </Button>
        )}
      </div>
      {open && (
        <form onSubmit={submit} className="bg-muted grid gap-3 rounded-lg p-3 sm:grid-cols-2">
          {open === "reaction" ? (
            <>
              <Field label={f("severity")}>
                <Select name="severity" required defaultValue="">
                  <option value="" disabled />
                  {SEVERITIES.map((s) => (
                    <option key={s} value={s}>
                      {f(s)}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={f("description")}>
                <Input name="description" required minLength={3} maxLength={1000} />
              </Field>
            </>
          ) : (
            <>
              <Field label={f("action")}>
                <Select value={cancel ? "cancel" : "change"} onChange={(e) => setCancel(e.target.value === "cancel")}>
                  <option value="change">{f("change")}</option>
                  <option value="cancel">{f("cancelDose")}</option>
                </Select>
              </Field>
              <Field label={f("reason")}>
                <Input name="reason" required minLength={3} maxLength={500} />
              </Field>
              {!cancel && (
                <>
                  <Field label={f("which")}>
                    <Select value={rowId} onChange={(e) => setRowId(e.target.value)}>
                      {rows.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.label}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <DoseFields row={row} dose={dose} context={context} />
                </>
              )}
            </>
          )}
          <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
            <Button type="submit" disabled={busy}>
              {common("save")}
            </Button>
            <Button variant="outline" onClick={() => show(null)}>
              {common("cancel")}
            </Button>
            <FormStatus error={error} saved={false} />
          </div>
        </form>
      )}
    </>
  );
}
