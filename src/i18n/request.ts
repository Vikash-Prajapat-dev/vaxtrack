import { cookies } from "next/headers";
import { getRequestConfig } from "next-intl/server";

export const locales = ["en", "hi"] as const;
export type Locale = (typeof locales)[number];

// The language is a cookie rather than a URL prefix.
// A page that prints in a chosen language passes `locale` to getTranslations.
export default getRequestConfig(async ({ locale: asked }) => {
  const requested = asked ?? (await cookies()).get("vaxtrack_locale")?.value;
  const locale: Locale = locales.find((l) => l === requested) ?? "en";

  return {
    locale,
    timeZone: "Asia/Kolkata",
    messages: (await import(`../../messages/${locale}.json`)).default,
  };
});
