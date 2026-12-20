"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/input";
import { FormStatus, useApi } from "@/components/use-api";
import { CALL_OUTCOMES, type CallOutcome } from "@/lib/calls";

export function CallForm({ childId, today }: { childId: string; today: string }) {
  const t = useTranslations("calls");
  const common = useTranslations("common");
  const { send, busy, error, saved, reset } = useApi();
  const [open, setOpen] = useState(false);
  const [outcome, setOutcome] = useState<CallOutcome | "">("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const ok = await send("/api/calls", "POST", {
      childId,
      outcome,
      nextFollowUp: form.get("nextFollowUp") ?? "",
      note: form.get("note"),
    });
    if (ok) {
      setOpen(false);
      setOutcome("");
    }
  }

  if (!open) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant="outline"
          onClick={() => {
            reset();
            setOpen(true);
          }}
        >
          {t("record")}
        </Button>
        <FormStatus error={null} saved={saved} />
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="bg-muted grid gap-3 rounded-lg p-3 sm:grid-cols-2">
      <Field label={t("outcome")}>
        <Select value={outcome} required onChange={(e) => setOutcome(e.target.value as CallOutcome)}>
          <option value="" disabled />
          {CALL_OUTCOMES.map((o) => (
            <option key={o} value={o}>
              {t(o)}
            </option>
          ))}
        </Select>
      </Field>
      {outcome !== "MOVED_AWAY" && (
        <Field label={outcome === "WILL_COME" ? t("comeDate") : t("followUp")}>
          <Input name="nextFollowUp" type="date" min={today} required={outcome === "WILL_COME"} />
        </Field>
      )}
      <Field label={outcome === "REFUSED" ? t("reason") : t("note")}>
        <Input name="note" maxLength={500} required={outcome === "REFUSED"} />
      </Field>
      {outcome === "MOVED_AWAY" && <p className="text-sm sm:col-span-2">{t("movedNote")}</p>}
      {outcome === "WRONG_NUMBER" && <p className="text-sm sm:col-span-2">{t("wrongNumberNote")}</p>}
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
        <Button type="submit" disabled={busy}>
          {common("save")}
        </Button>
        <Button variant="outline" onClick={() => setOpen(false)}>
          {common("cancel")}
        </Button>
        <FormStatus error={error} saved={false} />
      </div>
    </form>
  );
}
