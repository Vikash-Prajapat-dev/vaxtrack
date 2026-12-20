import { getTranslations } from "next-intl/server";
import { isDemo } from "@/lib/demo";

export async function DemoBanner() {
  if (!isDemo()) return null;
  const t = await getTranslations("demo");
  return (
    <p className="bg-amber-100 px-4 py-2 text-center text-sm font-medium text-amber-900 print:hidden">
      {t("banner")}
    </p>
  );
}
