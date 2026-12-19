import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { checkHealth } from "@/lib/health";

export const dynamic = "force-dynamic";

// Phase 1 setup check. Replaced by the landing page in Phase 6.
export default async function HomePage() {
  const [app, setup, health] = await Promise.all([
    getTranslations("app"),
    getTranslations("setup"),
    checkHealth(),
  ]);

  return (
    <main className="mx-auto flex min-h-screen max-w-lg items-center px-4">
      <Card className="w-full">
        <CardHeader>
          <CardTitle className="text-primary">{app("name")}</CardTitle>
          <p className="text-muted-foreground">{app("tagline")}</p>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <dl className="grid grid-cols-2 gap-y-2">
            <dt>{setup("database")}</dt>
            <dd className={health.ok ? "text-primary font-medium" : "text-destructive font-medium"}>
              {health.ok ? setup("connected") : setup("unreachable")}
            </dd>
            <dt>{setup("scheduleRows")}</dt>
            <dd className="font-medium">{health.scheduleRows}</dd>
          </dl>
          <p className="bg-muted rounded-lg p-3 text-sm">{setup("scheduleWarning")}</p>
          <Link
            href="/login"
            className="bg-primary text-primary-foreground rounded-md px-4 py-2 text-center text-sm font-medium"
          >
            {setup("signIn")}
          </Link>
        </CardContent>
      </Card>
    </main>
  );
}
