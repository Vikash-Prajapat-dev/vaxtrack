// The public landing page. It reads nothing from the database.
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { LanguageToggle } from "@/components/language-toggle";
import { isDemo } from "@/lib/demo";

const PROBLEM_SOURCE =
  "https://www.deccanherald.com/amp/story/india%2F16-lakh-indian-kids-missed-vital-vaccine-shots-in-2023-who-unicef-report-3105641";

const primary =
  "bg-primary text-primary-foreground inline-flex min-h-11 items-center justify-center rounded-md px-5 text-sm font-semibold";
const secondary =
  "border-primary text-primary inline-flex min-h-11 items-center justify-center rounded-md border px-5 text-sm font-semibold";

function Section({ id, title, children }: { id?: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="mx-auto w-full max-w-5xl px-4 py-10">
      <h2 className="mb-4 text-2xl font-semibold">{title}</h2>
      {children}
    </section>
  );
}

export default async function LandingPage() {
  const [app, t] = await Promise.all([getTranslations("app"), getTranslations("landing")]);
  // Set once the code is published; until then there is no address to give.
  const repo = process.env.REPO_URL || null;
  const demoUrl = isDemo() ? "/login" : process.env.DEMO_URL || null;
  const install = [
    `git clone ${repo ?? "<repository-address>"} vaxtrack && cd vaxtrack`,
    "cp .env.example .env        # then set the passwords in it",
    "docker compose up -d --build",
  ];

  return (
    <div className="flex flex-col">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3 px-4 py-3">
        <span className="text-primary text-lg font-semibold">{app("name")}</span>
        <div className="flex items-center gap-3">
          {!isDemo() && (
            <Link href="/login" className="text-sm font-medium underline">
              {t("signIn")}
            </Link>
          )}
          <LanguageToggle />
        </div>
      </header>

      <main>
        <div className="mx-auto grid w-full max-w-5xl gap-8 px-4 py-8 md:grid-cols-2 md:items-center">
          <div className="flex flex-col gap-4">
            <h1 className="text-4xl leading-tight font-bold md:text-5xl">{t("hero")}</h1>
            <p className="text-muted-foreground text-lg">{t("sub")}</p>
            <div className="flex flex-wrap gap-3">
              {demoUrl && (
                <a className={primary} href={demoUrl}>
                  {t("tryDemo")}
                </a>
              )}
              <a className={demoUrl ? secondary : primary} href="#install">
                {t("installFree")}
              </a>
            </div>
          </div>

          {/* Pictures of the two screens, drawn with invented names. */}
          <figure className="flex flex-col gap-3">
            <div className="rounded-xl border p-4 shadow-sm">
              <p className="mb-2 font-semibold">{t("sampleDue")}</p>
              <ul className="flex flex-col divide-y text-sm">
                {(
                  [
                    ["Ananya", "Pentavalent 1", "overdue"],
                    ["Kabir", "MR 1", "today"],
                    ["Meera", "OPV 2", "soon"],
                  ] as const
                ).map(([name, dose, state]) => (
                  <li key={name} className="flex items-center justify-between gap-2 py-2">
                    <span>
                      <span className="font-medium">{name}</span> · {dose}
                    </span>
                    <span
                      className={
                        state === "overdue"
                          ? "bg-destructive rounded-full px-2 py-0.5 text-xs font-medium text-white"
                          : "rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900"
                      }
                    >
                      {t(state)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="ml-auto w-4/5 rounded-xl border p-4 text-xs shadow-sm">
              <p className="mb-2 text-sm font-semibold">{t("sampleCard")}</p>
              {["BCG 1", "OPV 0", "Pentavalent 1"].map((dose, index) => (
                <p key={dose} className="flex justify-between border-b py-1">
                  <span>{dose}</span>
                  <span aria-hidden="true">{index < 2 ? "✓" : "—"}</span>
                </p>
              ))}
            </div>
            <figcaption className="text-muted-foreground text-xs">{t("sampleNote")}</figcaption>
          </figure>
        </div>

        <div className="bg-muted">
          <Section title={t("problemTitle")}>
            <p className="max-w-3xl">
              {t("problemFigure")}{" "}
              <a className="text-primary underline" href={PROBLEM_SOURCE} rel="noreferrer">
                {t("source")}
              </a>
            </p>
            <p className="mt-3 max-w-3xl">{t("problemPaper")}</p>
          </Section>
        </div>

        <Section title={t("howTitle")}>
          <ol className="grid gap-4 sm:grid-cols-2 md:grid-cols-4">
            {(["register", "record", "see", "call"] as const).map((step, index) => (
              <li key={step} className="rounded-xl border p-4">
                <span className="text-primary text-2xl font-bold">{index + 1}</span>
                <p className="mt-1">{t(`how_${step}`)}</p>
              </li>
            ))}
          </ol>
        </Section>

        <Section title={t("featuresTitle")}>
          <ul className="grid gap-4 sm:grid-cols-2 md:grid-cols-3">
            {(["dates", "lists", "card", "stock", "reports", "language"] as const).map((key) => (
              <li key={key} className="border-l-primary rounded-md border border-l-4 p-4">
                <h3 className="font-semibold">{t(`feature_${key}`)}</h3>
                <p className="text-muted-foreground mt-1 text-sm">{t(`feature_${key}_text`)}</p>
              </li>
            ))}
          </ul>
        </Section>

        <Section title={t("whoTitle")}>
          <p>{t("who")}</p>
        </Section>

        <div className="bg-muted">
          <Section title={t("privacyTitle")}>
            <p className="max-w-3xl">{t("privacy")}</p>
          </Section>
        </div>

        <Section id="install" title={t("installTitle")}>
          <p className="mb-3">{t("installNeeds")}</p>
          <pre className="bg-foreground text-background overflow-x-auto rounded-lg p-4 text-sm">
            <code>{install.join("\n")}</code>
          </pre>
          <p className="mt-3">{t("installThen")}</p>
          {repo && (
            <p className="mt-2">
              <a className="text-primary underline" href={`${repo}/blob/main/ADMIN_GUIDE.md`}>
                {t("guide")}
              </a>
            </p>
          )}
          <p className="mt-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm font-medium text-amber-900">
            {t("verify")}
          </p>
        </Section>

        <Section title={t("faqTitle")}>
          <div className="flex max-w-3xl flex-col gap-2">
            {(["free", "current", "uwin", "change"] as const).map((key) => (
              <details key={key} className="rounded-lg border p-3">
                <summary className="cursor-pointer font-medium">{t(`faq_${key}`)}</summary>
                <p className="text-muted-foreground mt-2">{t(`faq_${key}_answer`)}</p>
              </details>
            ))}
          </div>
        </Section>
      </main>

      <footer className="border-t">
        <div className="text-muted-foreground mx-auto flex w-full max-w-5xl flex-wrap gap-x-6 gap-y-2 px-4 py-6 text-sm">
          {repo ? (
            <a className="underline" href={repo}>
              GitHub
            </a>
          ) : (
            <span>{t("repoSoon")}</span>
          )}
          <span>{t("licence")}</span>
          <span>{t("contact")}</span>
        </div>
      </footer>
    </div>
  );
}
