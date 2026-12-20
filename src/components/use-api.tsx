"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { VALIDATION_KEYS } from "@/lib/validation-messages";

/** Sends JSON to the API, shows the error, and reloads server data on success. */
export function useApi() {
  const router = useRouter();
  const t = useTranslations("errors");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const detail = useTranslations("validation");

  /** The error in the screen's language, with any details the server gave. */
  function explain(code: string, message: string): string {
    if (code === "VALIDATION") {
      const lines = message.split("\n").map((line) => {
        const known = Object.keys(VALIDATION_KEYS).find((m) => line === m || line.endsWith(`: ${m}`));
        return known ? detail(VALIDATION_KEYS[known]!) : line;
      });
      return [t("VALIDATION"), ...lines].join("\n");
    }
    if (code === "INVALID_SCHEDULE") return `${t(code)}\n${message}`;
    return t.has(code) ? t(code) : message;
  }

  async function send<T>(url: string, method: "POST" | "PATCH", body: unknown): Promise<T | null> {
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (response.status === 401) {
        router.push("/login");
        return null;
      }
      const data = await response.json();
      if (!response.ok) {
        const { code, message } = data.error;
        setError(explain(code, message));
        return null;
      }
      setSaved(true);
      router.refresh();
      return data as T;
    } catch {
      setError(t("NETWORK"));
      return null;
    } finally {
      setBusy(false);
    }
  }

  return { send, busy, error, saved, reset: () => (setError(null), setSaved(false)) };
}

export function FormStatus({ error, saved }: { error: string | null; saved: boolean }) {
  const t = useTranslations("common");
  if (error) {
    return (
      <p role="alert" className="text-destructive text-sm whitespace-pre-line">
        {error}
      </p>
    );
  }
  return saved ? (
    <p role="status" className="text-primary text-sm">
      {t("saved")}
    </p>
  ) : null;
}
