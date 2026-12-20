// Wastage, reports, exports, audit log and retention, against a real database.
import type { ChildStatus } from "@prisma/client";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { addDays, todayInKolkata, toDbDate } from "@/lib/dates";
import { db } from "@/lib/db";
import { sessionList } from "@/server/due";
import { GET as getAudit } from "@/app/api/admin/audit/route";
import { GET as getRetention, POST as anonymise } from "@/app/api/admin/retention/route";
import { POST as postWastage } from "@/app/api/batches/[id]/wastage/route";
import { PATCH as patchChild } from "@/app/api/children/route";
import { GET as getChildExport } from "@/app/api/children/[id]/export/route";
import { GET as getDosesCsv } from "@/app/api/export/doses.csv/route";
import { GET as getReport } from "@/app/api/reports/[kind]/route";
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

const today = todayInKolkata();
const ago = (days: number) => addDays(today, -days);

let users: Awaited<ReturnType<typeof createRoleUsers>>;
let counter = 0;

beforeEach(async () => {
  await resetDatabase();
  users = await createRoleUsers();
  await createClinic();
  await loadSeedSchedule();
  signInAs(users.ADMIN);
});

afterAll(async () => {
  await resetDatabase();
  await db.$disconnect();
});

function addChild(name: string, ageDays: number, status: ChildStatus = "ACTIVE") {
  return db.child.create({
    data: {
      regNo: `T-${++counter}`,
      name,
      status,
      area: "Ward 1",
      dob: toDbDate(ago(ageDays)),
      sex: "FEMALE",
      guardianName: "Guardian",
      guardianPhone: "0000012345",
      consentAt: new Date(),
      consentNoticeVersion: "test",
      createdAt: toDbDate(ago(ageDays)),
    },
  });
}

async function rowId(code: string, doseNo = 1) {
  const row = await db.scheduleRow.findFirstOrThrow({ where: { doseNo, vaccine: { code } } });
  return row.id;
}

async function give(childId: string, code: string, doseNo: number, daysAgo: number, batchId?: string) {
  return db.dose.create({
    data: {
      childId,
      batchId,
      scheduleRowId: await rowId(code, doseNo),
      givenOn: toDbDate(ago(daysAgo)),
      site: "Left thigh",
      givenById: users.NURSE.id,
    },
  });
}

async function addBatch(code: string, qtyReceived: number) {
  const vaccine = await db.vaccine.findUniqueOrThrow({ where: { code } });
  return db.batch.create({
    data: { vaccineId: vaccine.id, batchNo: "B1", expiry: toDbDate(addDays(today, 200)), qtyReceived },
  });
}

const waste = (batchId: string, body: object) =>
  postWastage(request("POST", body), params({ id: batchId }));

async function readReport<T>(kind: string) {
  const response = await getReport(request("GET"), params({ kind }));
  expect(response.status).toBe(200);
  return (await response.json()) as { rows: T[] };
}

describe("wastage", () => {
  it("takes doses out of stock and will not take more than are left", async () => {
    const child = await addChild("One", 100);
    const batch = await addBatch("PENTA", 10);
    await give(child.id, "PENTA", 1, 30, batch.id);

    expect((await waste(batch.id, { qty: 10, reason: "BROKEN" })).status).toBe(409);
    expect((await waste(batch.id, { qty: 3, reason: "OPEN_VIAL" })).status).toBe(201);
    expect((await db.batch.findUniqueOrThrow({ where: { id: batch.id } })).qtyWasted).toBe(3);

    const { rows } = await readReport<{ received: number; used: number; wasted: number; percent: number }>(
      "wastage",
    );
    expect(rows).toEqual([expect.objectContaining({ received: 10, used: 1, wasted: 3, percent: 75 })]);
  });

  it("needs a note for any other reason", async () => {
    const batch = await addBatch("BCG", 5);
    expect((await waste(batch.id, { qty: 1, reason: "OTHER" })).status).toBe(400);
  });
});

describe("reports", () => {
  it("counts coverage and dropout from valid doses", async () => {
    const finished = await addChild("Finished", 200);
    await give(finished.id, "PENTA", 1, 150);
    await give(finished.id, "PENTA", 2, 120);
    await give(finished.id, "PENTA", 3, 90);
    const stopped = await addChild("Stopped", 200);
    await give(stopped.id, "PENTA", 1, 150);
    // Too early, so it does not count as a first dose.
    const early = await addChild("Early", 200);
    await give(early.id, "PENTA", 1, 190);

    type Cover = { vaccineName: string; doseNo: number; eligible: number; covered: number };
    const penta1 = (await readReport<Cover>("coverage")).rows.find(
      (r) => r.vaccineName === "Pentavalent" && r.doseNo === 1,
    );
    expect(penta1).toMatchObject({ eligible: 3, covered: 2 });

    type Drop = { vaccineName: string; started: number; finished: number; percent: number };
    const course = (await readReport<Drop>("dropout")).rows.find((r) => r.vaccineName === "Pentavalent");
    expect(course).toMatchObject({ started: 2, finished: 1, percent: 50 });
  });

  it("gives CSV when asked", async () => {
    const url = "http://localhost:3011/api/reports/coverage?format=csv";
    const response = await getReport(new Request(url), params({ kind: "coverage" }));
    expect(response.headers.get("content-type")).toContain("text/csv");
    expect(await response.text()).toContain("vaccine,dose,eligible,covered,percent");
  });
});

describe("exports", () => {
  it("leaves opted-out children out of the dose file and logs the download", async () => {
    const kept = await addChild("Kept", 100);
    const gone = await addChild("Gone", 100, "OPTED_OUT");
    await give(kept.id, "BCG", 1, 99);
    await give(gone.id, "BCG", 1, 99);

    const csv = await (await getDosesCsv(request("GET"), params())).text();
    expect(csv).toContain("Kept");
    expect(csv).not.toContain("Gone");
    expect(await db.auditLog.count({ where: { action: "export.doses" } })).toBe(1);
  });

  it("gives one child's whole record", async () => {
    const child = await addChild("Kept", 100);
    await give(child.id, "BCG", 1, 99);
    const response = await getChildExport(request("GET"), params({ id: child.id }));
    const body = (await response.json()) as { child: { name: string }; doses: unknown[] };
    expect(body.child.name).toBe("Kept");
    expect(body.doses).toHaveLength(1);
  });
});

describe("retention", () => {
  const list = async () =>
    (await (await getRetention(request("GET"), params())).json()) as {
      children: { id: string; reason: string }[];
    };

  it("offers only opted-out and long-inactive records", async () => {
    const out = await addChild("Out", 100, "OPTED_OUT");
    const old = await addChild("Old", 11 * 365);
    await addChild("Current", 100);
    const { children } = await list();
    expect(children.map((c) => [c.id, c.reason]).sort()).toEqual(
      [
        [old.id, "OLD"],
        [out.id, "OPTED_OUT"],
      ].sort(),
    );
  });

  it("removes what identifies the family, keeps the doses, and stays removed", async () => {
    const child = await addChild("Out", 100, "OPTED_OUT");
    await give(child.id, "BCG", 1, 99);
    const body = { childId: child.id, confirmRegNo: child.regNo };

    const wrong = { ...body, confirmRegNo: "T-0" };
    expect((await anonymise(request("POST", wrong), params())).status).toBe(400);
    expect((await anonymise(request("POST", body), params())).status).toBe(200);

    const after = await db.child.findUniqueOrThrow({
      where: { id: child.id },
      include: { doses: true },
    });
    expect(after).toMatchObject({ name: "Removed", guardianPhone: "", anonymised: true });
    expect(after.dob.getUTCDate()).toBe(1);
    expect(after.doses).toHaveLength(1);
    expect((await list()).children).toEqual([]);

    const edit = await patchChild(request("PATCH", { id: child.id, name: "Back" }), params());
    expect(edit.status).toBe(409);
  });

  it("refuses a record that is still in use", async () => {
    const child = await addChild("Current", 100);
    const body = { childId: child.id, confirmRegNo: child.regNo };
    expect((await anonymise(request("POST", body), params())).status).toBe(409);
  });
});

describe("audit log", () => {
  it("shows the newest entry first with who did it", async () => {
    const batch = await addBatch("BCG", 5);
    await waste(batch.id, { qty: 1, reason: "BROKEN" });
    const page = (await (await getAudit(request("GET"), params())).json()) as {
      entries: { action: string; actor: string }[];
    };
    expect(page.entries[0]).toMatchObject({ action: "batch.wastage", actor: "ADMIN" });
  });
});

describe("session sheet", () => {
  it("lists those due that day and those who promised to come", async () => {
    await addChild("Due soon", 38); // Pentavalent 1 due in 4 days
    const late = await addChild("Promised", 100);
    const date = addDays(today, 4);
    expect((await sessionList(db, date)).map((c) => c.name)).toEqual(["Due soon"]);

    await db.callLog.create({
      data: { childId: late.id, calledById: users.DESK.id, outcome: "WILL_COME", nextFollowUp: toDbDate(date) },
    });
    expect((await sessionList(db, date)).map((c) => c.name)).toEqual(["Due soon", "Promised"]);
  });
});
