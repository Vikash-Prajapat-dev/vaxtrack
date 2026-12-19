import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { scheduleToCsv } from "@/lib/schedule-csv";
import { verifyLogin } from "@/server/login";
import { hashPassword } from "@/server/password";
import { currentSchedule } from "@/server/schedule";
import { GET as getClinic } from "@/app/api/clinic/route";
import { POST as importRoute } from "@/app/api/admin/schedule/import/route";
import { PATCH as patchUser } from "@/app/api/admin/users/[id]/route";
import { GET as getUsers, POST as postUser } from "@/app/api/admin/users/route";
import { GET as getBatches, POST as postBatch } from "@/app/api/batches/route";
import { POST as changePassword } from "@/app/api/account/password/route";
import {
  createClinic,
  createRoleUsers,
  loadSeedSchedule,
  params,
  request,
  resetDatabase,
  session,
  signInAs,
} from "./helpers";

vi.mock("@/auth", () => ({ auth: async () => (session.user ? { user: session.user } : null) }));

let users: Awaited<ReturnType<typeof createRoleUsers>>;

beforeEach(async () => {
  await resetDatabase();
  users = await createRoleUsers();
  await createClinic();
});

afterAll(async () => {
  await resetDatabase();
  await db.$disconnect();
});

const newUser = { name: "Asha", phone: "+91 90000-00001", password: "a-long-password", role: "NURSE" };

describe("login", () => {
  const password = "correct-password";
  beforeEach(async () => {
    await db.user.update({
      where: { id: users.NURSE.id },
      data: { passwordHash: await hashPassword(password) },
    });
  });
  const login = (pw: string, at?: Date) => verifyLogin(db, users.NURSE.phone, pw, null, at);

  it("accepts the right password and records it", async () => {
    expect(await login(password)).toMatchObject({ ok: true, user: { role: "NURSE" } });
    expect(await db.auditLog.count({ where: { action: "login" } })).toBe(1);
  });

  it("locks after five wrong passwords, then opens again after 15 minutes", async () => {
    const now = new Date("2026-12-19T10:00:00Z");
    for (let i = 0; i < 4; i++) {
      expect(await login("wrong", now)).toEqual({ ok: false, reason: "invalid" });
    }
    expect(await login("wrong", now)).toEqual({ ok: false, reason: "locked" });
    expect(await login(password, now)).toEqual({ ok: false, reason: "locked" });
    expect(await login(password, new Date("2026-12-19T10:15:01Z"))).toMatchObject({ ok: true });
  });

  it("refuses an inactive or unknown user alike", async () => {
    await db.user.update({ where: { id: users.NURSE.id }, data: { active: false } });
    expect(await login(password)).toEqual({ ok: false, reason: "invalid" });
    expect(await verifyLogin(db, "9999999999", password, null)).toEqual({ ok: false, reason: "invalid" });
  });
});

describe("sessions", () => {
  it("end at once when the user is deactivated or the password is reset", async () => {
    signInAs(users.NURSE);
    await db.user.update({ where: { id: users.NURSE.id }, data: { active: false } });
    expect((await getClinic(request("GET"), params())).status).toBe(401);

    signInAs(users.DESK);
    await db.user.update({ where: { id: users.DESK.id }, data: { tokenVersion: { increment: 1 } } });
    expect((await getClinic(request("GET"), params())).status).toBe(401);
  });

  it("take the role from the database, not the session", async () => {
    signInAs(users.ADMIN);
    await db.user.update({ where: { id: users.ADMIN.id }, data: { role: "DESK" } });
    expect((await getUsers(request("GET"), params())).status).toBe(403);
  });
});

describe("users", () => {
  beforeEach(() => signInAs(users.ADMIN));

  it("creates a user with a tidy phone number and never returns the hash", async () => {
    const response = await postUser(request("POST", newUser), params());
    expect(response.status).toBe(201);
    const body = await response.json();
    expect(body.phone).toBe("9000000001");
    expect(JSON.stringify(body)).not.toMatch(/password/i);
    const saved = await db.user.findUniqueOrThrow({ where: { id: body.id } });
    expect(saved.passwordHash).toMatch(/^\$2[aby]\$12\$/);
  });

  it("answers 409 for a phone already in use", async () => {
    await postUser(request("POST", newUser), params());
    expect((await postUser(request("POST", newUser), params())).status).toBe(409);
  });

  it("keeps at least one active admin", async () => {
    const response = await patchUser(request("PATCH", { active: false }), params({ id: users.ADMIN.id }));
    expect(response.status).toBe(409);
    expect((await response.json()).error.code).toBe("LAST_ADMIN");
  });

  it("refuses a request sent by another site", async () => {
    const evil = request("POST", newUser, { origin: "http://localhost:3007" });
    expect((await postUser(evil, params())).status).toBe(403);
    const own = request("POST", newUser, { origin: "http://localhost:3011" });
    expect((await postUser(own, params())).status).toBe(201);
  });

  it("changes a password only with the current one", async () => {
    await db.user.update({
      where: { id: users.ADMIN.id },
      data: { passwordHash: await hashPassword("old-password-1") },
    });
    const change = (currentPassword: string) =>
      changePassword(request("POST", { currentPassword, newPassword: "new-password-1" }), params());
    expect((await change("nope")).status).toBe(400);
    expect((await change("old-password-1")).status).toBe(200);
    // The old session stops working.
    expect((await getUsers(request("GET"), params())).status).toBe(401);
  });
});

describe("wrong current password", () => {
  it("locks for 15 minutes, not for good", async () => {
    const passwordHash = await hashPassword("old-password-1");
    await db.user.update({ where: { id: users.ADMIN.id }, data: { passwordHash } });
    signInAs(users.ADMIN);
    const statuses: number[] = [];
    for (let i = 0; i < 5; i++) {
      const body = { currentPassword: "nope", newPassword: "new-password-1" };
      statuses.push((await changePassword(request("POST", body), params())).status);
    }
    expect(statuses).toEqual([400, 400, 400, 400, 429]);

    const login = (at: Date) => verifyLogin(db, users.ADMIN.phone, "old-password-1", null, at);
    expect(await login(new Date())).toEqual({ ok: false, reason: "locked" });
    expect(await login(new Date(Date.now() + 16 * 60_000))).toMatchObject({ ok: true });
  });
});

describe("schedule import", () => {
  beforeEach(async () => {
    await loadSeedSchedule();
    signInAs(users.ADMIN);
  });
  const run = (body: object) => importRoute(request("POST", body), params());

  it("previews without changing anything, then applies and switches off missing rows", async () => {
    const rows = await currentSchedule(db);
    const next = structuredClone(rows).filter((r) => !(r.vaccine === "TD" && r.dose === 2));
    next.find((r) => r.vaccine === "BCG")!.latestDays = 300;
    const csv = scheduleToCsv(next);

    const preview = await (await run({ source: "csv", csv, apply: false })).json();
    expect(preview.diff.deactivated).toEqual(["TD-2"]);
    expect(await currentSchedule(db)).toEqual(rows);

    expect((await run({ source: "csv", csv, apply: true })).status).toBe(200);
    const after = await currentSchedule(db);
    expect(after).toHaveLength(rows.length);
    expect(after.find((r) => r.vaccine === "BCG")!.latestDays).toBe(300);
    expect(after.find((r) => r.vaccine === "TD" && r.dose === 2)!.active).toBe(false);
  });

  it("rejects a bad file and leaves the schedule alone", async () => {
    const rows = await currentSchedule(db);
    const csv = scheduleToCsv(rows).replace("BCG,1,0", "XYZ,1,0");
    const response = await run({ source: "csv", csv, apply: true });
    expect(response.status).toBe(400);
    expect((await response.json()).error.message).toMatch(/XYZ-1: unknown vaccine/);
    expect(await currentSchedule(db)).toEqual(rows);
  });
});

describe("stock", () => {
  beforeEach(async () => {
    await loadSeedSchedule();
    signInAs(users.NURSE);
  });

  it("adds a batch once and lists what is left", async () => {
    const vaccine = await db.vaccine.findUniqueOrThrow({ where: { code: "BCG" } });
    const batch = { vaccineId: vaccine.id, batchNo: "B1", expiry: "2099-01-31", qtyReceived: 20 };
    expect((await postBatch(request("POST", batch), params())).status).toBe(201);
    expect((await postBatch(request("POST", batch), params())).status).toBe(409);

    const stock = await (await getBatches(request("GET"), params())).json();
    expect(stock.batches).toMatchObject([{ batchNo: "B1", used: 0, remaining: 20, expiryState: "ok" }]);
    expect(stock.lowStock.map((v: { vaccineName: string }) => v.vaccineName)).not.toContain("BCG");
  });

  it("refuses an expired batch and an impossible date", async () => {
    const vaccine = await db.vaccine.findFirstOrThrow();
    for (const expiry of ["2020-01-01", "2027-02-30"]) {
      const batch = { vaccineId: vaccine.id, batchNo: "B2", expiry, qtyReceived: 1 };
      expect((await postBatch(request("POST", batch), params())).status).toBe(400);
    }
  });
});
