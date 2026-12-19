import { getTranslations } from "next-intl/server";
import { db } from "@/lib/db";
import { requirePage } from "@/server/require-page";
import { listUsers } from "@/server/users";
import { UsersManager } from "./users-manager";

export default async function UsersPage() {
  await requirePage(["ADMIN"]);
  const t = await getTranslations("users");

  return (
    <>
      <h1 className="text-2xl font-semibold">{t("title")}</h1>
      <UsersManager users={await listUsers(db)} />
    </>
  );
}
