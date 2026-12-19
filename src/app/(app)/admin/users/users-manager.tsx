"use client";

import type { Role } from "@prisma/client";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/input";
import { FormStatus, useApi } from "@/components/use-api";
import { ROLES } from "@/lib/validation";

interface UserRow {
  id: string;
  name: string;
  phone: string;
  role: Role;
  active: boolean;
}

export function UsersManager({ users }: { users: UserRow[] }) {
  const t = useTranslations("users");
  const common = useTranslations("common");
  const roles = useTranslations("roles");
  const { send, busy, error, saved, reset } = useApi();
  const [editing, setEditing] = useState<UserRow | null>(null);

  function edit(user: UserRow | null) {
    reset();
    setEditing(user);
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const form = new FormData(element);
    const password = String(form.get("password"));
    const base = { name: form.get("name"), role: form.get("role") };
    const ok = editing
      ? await send(`/api/admin/users/${editing.id}`, "PATCH", {
          ...base,
          active: form.get("active") === "on",
          ...(password && { password }),
        })
      : await send("/api/admin/users", "POST", { ...base, phone: form.get("phone"), password });
    if (ok) {
      element.reset();
      setEditing(null);
    }
  }

  return (
    <>
      <Card>
        <CardContent className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>{t("name")}</th>
                <th>{t("phone")}</th>
                <th>{t("role")}</th>
                <th>{t("status")}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id} className={user.active ? "" : "text-muted-foreground"}>
                  <td>{user.name}</td>
                  <td>{user.phone}</td>
                  <td>{roles(user.role)}</td>
                  <td>{t(user.active ? "active" : "inactive")}</td>
                  <td>
                    <Button variant="outline" onClick={() => edit(user)}>
                      {common("edit")}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">
            {editing ? t("editUser", { name: editing.name }) : t("add")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {/* The key resets the fields when another user is chosen. */}
          <form
            key={editing?.id ?? "new"}
            method="post"
            onSubmit={submit}
            className="grid gap-4 sm:grid-cols-2"
          >
            <Field label={t("name")}>
              <Input name="name" defaultValue={editing?.name} required maxLength={100} />
            </Field>
            <Field label={t("phone")}>
              <Input
                name="phone"
                type="tel"
                defaultValue={editing?.phone}
                disabled={Boolean(editing)}
                required
              />
            </Field>
            <Field label={t("role")}>
              <Select name="role" defaultValue={editing?.role ?? "NURSE"}>
                {ROLES.map((role) => (
                  <option key={role} value={role}>
                    {roles(role)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t(editing ? "newPassword" : "password")}>
              <Input
                name="password"
                type="password"
                autoComplete="new-password"
                minLength={10}
                required={!editing}
              />
            </Field>
            {editing && (
              <label className="flex items-center gap-2 text-sm font-medium">
                <input
                  name="active"
                  type="checkbox"
                  className="accent-primary size-4"
                  defaultChecked={editing.active}
                />
                {t("active")}
              </label>
            )}
            <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
              <Button type="submit" disabled={busy}>
                {editing ? common("save") : t("add")}
              </Button>
              {editing && (
                <Button variant="outline" onClick={() => edit(null)}>
                  {common("cancel")}
                </Button>
              )}
              <FormStatus error={error} saved={saved} />
            </div>
          </form>
        </CardContent>
      </Card>
    </>
  );
}
