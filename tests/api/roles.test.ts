/// <reference types="vite/client" />
// Every API route, for every role and for a signed-out visitor.
import type { Role } from "@prisma/client";
import { readdirSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { ROLES } from "@/lib/validation";
import { createClinic, createRoleUsers, params, request, resetDatabase, session, signInAs } from "./helpers";

vi.mock("@/auth", () => ({ auth: async () => (session.user ? { user: session.user } : null) }));

type Handler = (req: Request, route: ReturnType<typeof params>) => Promise<Response>;
type Module = Partial<Record<"GET" | "POST" | "PATCH" | "PUT" | "DELETE", Handler>>;

const ROUTES: { route: string; method: keyof Module; roles: readonly Role[] }[] = [
  { route: "account/password", method: "POST", roles: ROLES },
  { route: "admin/schedule", method: "GET", roles: ["ADMIN", "DOCTOR"] },
  { route: "admin/schedule/import", method: "POST", roles: ["ADMIN"] },
  { route: "admin/users", method: "GET", roles: ["ADMIN"] },
  { route: "admin/users", method: "POST", roles: ["ADMIN"] },
  { route: "admin/users/[id]", method: "PATCH", roles: ["ADMIN"] },
  { route: "admin/vaccines", method: "GET", roles: ["ADMIN"] },
  { route: "admin/vaccines", method: "POST", roles: ["ADMIN"] },
  { route: "admin/vaccines/[id]", method: "PATCH", roles: ["ADMIN"] },
  { route: "batches", method: "GET", roles: ["NURSE", "ADMIN"] },
  { route: "batches", method: "POST", roles: ["NURSE", "ADMIN"] },
  { route: "clinic", method: "GET", roles: ROLES },
  { route: "clinic", method: "PATCH", roles: ["ADMIN"] },
  { route: "children", method: "GET", roles: ROLES },
  { route: "children", method: "POST", roles: ROLES },
  { route: "children", method: "PATCH", roles: ROLES },
  { route: "children/[id]/timeline", method: "GET", roles: ["NURSE", "DOCTOR", "DESK"] },
  { route: "children/[id]/doses", method: "POST", roles: ["NURSE", "DOCTOR"] },
  { route: "doses/[id]/correct", method: "POST", roles: ["DOCTOR"] },
  { route: "doses/[id]/adverse-events", method: "POST", roles: ["NURSE", "DOCTOR"] },
  { route: "due", method: "GET", roles: ["NURSE", "DESK", "DOCTOR"] },
  { route: "calls", method: "POST", roles: ["DESK", "NURSE"] },
  { route: "batches/[id]/wastage", method: "POST", roles: ["NURSE", "ADMIN"] },
  { route: "reports/[kind]", method: "GET", roles: ["DOCTOR", "ADMIN"] },
  { route: "export/doses.csv", method: "GET", roles: ["DOCTOR", "ADMIN"] },
  { route: "admin/audit", method: "GET", roles: ["ADMIN"] },
  { route: "admin/retention", method: "GET", roles: ["ADMIN"] },
  { route: "admin/retention", method: "POST", roles: ["ADMIN"] },
  { route: "children/[id]/export", method: "GET", roles: ["ADMIN", "DOCTOR"] },
];
// demo/reset is guarded by a secret and tested in demo.test.ts.
const PUBLIC = ["auth/[...nextauth]", "health", "demo/reset"];

// A glob, because a plain dynamic import cannot reach nested route folders.
const MODULES = import.meta.glob<Module>("../../src/app/api/**/route.ts");
const load = (route: string) => MODULES[`../../src/app/api/${route}/route.ts`]!();

let users: Awaited<ReturnType<typeof createRoleUsers>>;

beforeAll(async () => {
  await resetDatabase();
  users = await createRoleUsers();
  await createClinic();
});

afterAll(async () => {
  await resetDatabase();
  await db.$disconnect();
});

it("lists every route file and method, so none goes untested", async () => {
  const root = path.join(process.cwd(), "src", "app", "api");
  const found: string[] = [];
  for (const file of readdirSync(root, { recursive: true, encoding: "utf8" })) {
    if (!file.endsWith("route.ts")) continue;
    const route = path.dirname(file).split(path.sep).join("/");
    if (PUBLIC.includes(route)) continue;
    for (const method of Object.keys(await load(route))) {
      if (["GET", "POST", "PATCH", "PUT", "DELETE"].includes(method)) found.push(`${method} ${route}`);
    }
  }
  expect(found.sort()).toEqual(ROUTES.map((r) => `${r.method} ${r.route}`).sort());
});

describe.each(ROUTES)("$method /api/$route", ({ route, method, roles }) => {
  const call = async () => {
    const handler = (await load(route))[method]!;
    // An empty body: an allowed role gets past the role check to validation.
    const body = method === "GET" ? undefined : {};
    return handler(request(method, body), params({ id: "missing" }));
  };

  it("refuses a signed-out visitor", async () => {
    signInAs(null);
    expect((await call()).status).toBe(401);
  });

  it.each(ROLES)("applies the rule for %s", async (role) => {
    signInAs(users[role]);
    const status = (await call()).status;
    if (roles.includes(role)) expect([200, 400, 404]).toContain(status);
    else expect(status).toBe(403);
  });
});
