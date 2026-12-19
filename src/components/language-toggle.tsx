"use client";

import { useLocale } from "next-intl";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

export function LanguageToggle() {
  const locale = useLocale();
  const router = useRouter();
  const next = locale === "en" ? "hi" : "en";

  return (
    <Button
      variant="outline"
      lang={next}
      onClick={() => {
        document.cookie = `vaxtrack_locale=${next}; path=/; max-age=31536000; samesite=lax`;
        router.refresh();
      }}
    >
      {next === "hi" ? "हिन्दी" : "English"}
    </Button>
  );
}
