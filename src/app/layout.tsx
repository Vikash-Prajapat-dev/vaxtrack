import type { Metadata, Viewport } from "next";
import { Inter, Noto_Sans_Devanagari } from "next/font/google";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { DemoBanner } from "@/components/demo-banner";
import { RegisterServiceWorker } from "@/components/register-sw";
import "./globals.css";

// Downloaded when the app is built and served by it: no internet needed to run.
const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
// Not preloaded: the browser fetches it only when a page has Hindi on it.
const devanagari = Noto_Sans_Devanagari({
  subsets: ["devanagari"],
  variable: "--font-devanagari",
  preload: false,
});

export const viewport: Viewport = { themeColor: "#0f766e" };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("app");
  return { title: t("name"), description: t("tagline") };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang={await getLocale()} className={`${inter.variable} ${devanagari.variable}`}>
      <body className="min-h-screen font-sans antialiased">
        <DemoBanner />
        <NextIntlClientProvider>{children}</NextIntlClientProvider>
        <RegisterServiceWorker />
      </body>
    </html>
  );
}
