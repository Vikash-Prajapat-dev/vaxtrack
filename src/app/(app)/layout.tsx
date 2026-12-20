import type { Role } from "@prisma/client";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { signOut } from "@/auth";
import { LanguageToggle } from "@/components/language-toggle";
import { Button } from "@/components/ui/button";
import { ROLES } from "@/lib/validation";
import { requirePage } from "@/server/require-page";

const LINKS: { href: string; key: string; roles: readonly Role[] }[] = [
  { href: "/dashboard", key: "dashboard", roles: ROLES },
  { href: "/due", key: "due", roles: ["NURSE", "DESK", "DOCTOR"] },
  { href: "/children", key: "children", roles: ROLES },
  { href: "/session", key: "session", roles: ["NURSE", "DESK", "DOCTOR"] },
  { href: "/stock", key: "stock", roles: ["NURSE", "ADMIN"] },
  { href: "/reports", key: "reports", roles: ["DOCTOR", "ADMIN"] },
  { href: "/admin/schedule", key: "schedule", roles: ["ADMIN", "DOCTOR"] },
  { href: "/admin/vaccines", key: "vaccines", roles: ["ADMIN"] },
  { href: "/admin/users", key: "users", roles: ["ADMIN"] },
  { href: "/admin/clinic", key: "clinic", roles: ["ADMIN"] },
  { href: "/admin/audit", key: "audit", roles: ["ADMIN"] },
  { href: "/admin/retention", key: "privacy", roles: ["ADMIN"] },
];

async function logout() {
  "use server";
  await signOut({ redirectTo: "/login" });
}

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requirePage();
  const [app, t, roles] = await Promise.all([
    getTranslations("app"),
    getTranslations("nav"),
    getTranslations("roles"),
  ]);

  return (
    <>
      <header className="border-b print:hidden">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
          <Link href="/dashboard" className="text-primary text-lg font-semibold">
            {app("name")}
          </Link>
          {/* On a phone the menu takes its own row below the other controls. */}
          <nav className="order-last flex w-full flex-wrap gap-x-4 gap-y-1 text-sm md:order-none md:w-auto">
            {LINKS.filter((link) => link.roles.includes(user.role)).map((link) => (
              <Link key={link.href} href={link.href} className="hover:text-primary py-2">
                {t(link.key)}
              </Link>
            ))}
          </nav>
          <Link href="/account" className="hover:text-primary ml-auto text-sm">
            {user.name} · {roles(user.role)}
          </Link>
          <LanguageToggle />
          <form action={logout}>
            <Button type="submit" variant="outline">
              {t("logout")}
            </Button>
          </form>
        </div>
      </header>
      <main className="mx-auto flex max-w-5xl flex-col gap-6 px-4 py-6">{children}</main>
    </>
  );
}
