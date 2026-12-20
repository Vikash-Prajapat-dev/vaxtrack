// Demo mode and the nightly reset. The reset empties a database, so most of
// these are about when it must not.
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from "@/lib/demo";
import { MAX_FAILED_LOGINS, verifyLogin } from "@/server/login";
import { seedDatabase } from "@/server/seed";
import { POST as changePassword } from "@/app/api/account/password/route";
import { POST as createUser } from "@/app/api/admin/users/route";
import { GET as reset } from "@/app/api/demo/reset/route";
import { createRoleUsers, params, request, resetDatabase, session, signInAs } from "./helpers";

vi.mock("@/auth", () => ({ auth: async () => (session.user ? { user: session.user } : null) }));

const SECRET = "test-cron-secret-0123456789";
const call = (secret = SECRET) =>
  reset(new Request("http://localhost/api/demo/reset", { headers: { authorization: `Bearer ${secret}` } }));
const demo = () => {
  vi.stubEnv("DEMO_MODE", "true");
  vi.stubEnv("CRON_SECRET", SECRET);
};

beforeEach(resetDatabase);
afterEach(() => vi.unstubAllEnvs());
afterAll(async () => {
  await resetDatabase();
  await db.$disconnect();
});

describe("reset", () => {
  it("does not exist outside the demo", async () => {
    vi.stubEnv("CRON_SECRET", SECRET);
    expect((await call()).status).toBe(404);
  });

  it("needs the secret", async () => {
    demo();
    expect((await call("wrong")).status).toBe(401);
    vi.stubEnv("CRON_SECRET", "");
    expect((await call("")).status).toBe(401);
  });

  it("never empties a real register, even with DEMO_MODE set by mistake", async () => {
    await createRoleUsers();
    demo();
    expect((await call()).status).toBe(409);
    await expect(seedDatabase(db, { demo: true, sample: true })).rejects.toThrow("empty database");
    expect(await db.user.count()).toBe(4);
  });

  it("puts a demo database back as it started", async () => {
    demo();
    await seedDatabase(db, { demo: true, sample: true });
    const before = await db.dose.count();
    await db.child.updateMany({ data: { name: "Scribble" } });
    await db.user.updateMany({ data: { active: false } });

    expect((await call()).status).toBe(200);
    expect(await db.child.count()).toBe(80);
    expect(await db.child.count({ where: { name: "Scribble" } })).toBe(0);
    expect(await db.dose.count()).toBe(before);
    expect(await db.user.count({ where: { active: true } })).toBe(DEMO_ACCOUNTS.length);
  });
});

describe("demo restrictions", () => {
  it("never locks a demo account", async () => {
    demo();
    await seedDatabase(db, { demo: true, sample: false });
    const { phone } = DEMO_ACCOUNTS[0];
    for (let i = 0; i <= MAX_FAILED_LOGINS; i++) await verifyLogin(db, phone, "wrong", null);
    expect((await verifyLogin(db, phone, DEMO_PASSWORD, null)).ok).toBe(true);
  });

  it("refuses password and user changes", async () => {
    const users = await createRoleUsers();
    signInAs(users.ADMIN);
    demo();
    expect((await changePassword(request("POST", {}), params())).status).toBe(403);
    expect((await createUser(request("POST", {}), params())).status).toBe(403);
  });
});
