// Due and overdue lists and the call log, against a real database.
import type { ChildStatus } from "@prisma/client";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { addDays, todayInKolkata, toDbDate } from "@/lib/dates";
import { db } from "@/lib/db";
import type { DueChild } from "@/server/due";
import { POST as postCall } from "@/app/api/calls/route";
import { GET as getTimeline } from "@/app/api/children/[id]/timeline/route";
import { GET as getDue } from "@/app/api/due/route";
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
  signInAs(users.DESK);
});

afterAll(async () => {
  await resetDatabase();
  await db.$disconnect();
});

function addChild(name: string, ageDays: number, area = "Ward 1", status: ChildStatus = "ACTIVE") {
  return db.child.create({
    data: {
      regNo: `T-${++counter}`,
      name,
      area,
      status,
      dob: toDbDate(ago(ageDays)),
      sex: "FEMALE",
      guardianName: "Guardian",
      guardianPhone: "0000012345",
      consentAt: new Date(),
      consentNoticeVersion: "test",
    },
  });
}

async function list(query = "") {
  const response = await getDue(new Request(`http://localhost:3011/api/due?${query}`), params());
  expect(response.status).toBe(200);
  return (await response.json()) as { overdue: DueChild[]; due: DueChild[]; repeats: DueChild[] };
}

const names = (children: DueChild[]) => children.map((c) => c.name).sort();
const dosesOf = (children: DueChild[], name: string) =>
  (children.find((c) => c.name === name)?.doses ?? []).map((d) => `${d.vaccineName} ${d.doseNo}`);

const call = (body: object) => postCall(request("POST", body), params());

describe("due and overdue lists", () => {
  it("separates what is due this week from what is overdue", async () => {
    await addChild("Newborn", 0);
    await addChild("Six weeks soon", 38); // due in 4 days
    await addChild("Late", 100);

    const { due, overdue } = await list();
    expect(names(due)).toEqual(["Newborn", "Six weeks soon"]);
    expect(dosesOf(due, "Six weeks soon")).toContain("Pentavalent 1");
    expect(names(overdue)).toContain("Late");
    expect(dosesOf(overdue, "Late")).toContain("Pentavalent 1");
    // The second dose cannot be due while the first is missing.
    expect(dosesOf(overdue, "Late")).not.toContain("Pentavalent 2");
  });

  it("filters by vaccine, area and dates", async () => {
    await addChild("North", 100, "North");
    await addChild("South", 100, "South");
    await addChild("Later", 30, "South");

    expect(names((await list("area=South")).overdue)).not.toContain("North");
    const bcg = await list("vaccine=BCG");
    expect(dosesOf(bcg.overdue, "North")).toEqual(["BCG 1"]);
    expect(names((await list("vaccine=PENTA")).due)).not.toContain("Later");
    const range = `vaccine=PENTA&from=${addDays(today, 10)}&to=${addDays(today, 20)}`;
    expect(names((await list(range)).due)).toEqual(["Later"]);
  });

  it("refuses a range that ends before it starts", async () => {
    const url = `http://localhost:3011/api/due?from=${today}&to=${ago(1)}`;
    expect((await getDue(new Request(url), params())).status).toBe(400);
  });

  it("leaves out children who moved, died or opted out", async () => {
    for (const status of ["MOVED", "DECEASED", "OPTED_OUT"] as const) {
      await addChild(status, 100, "Ward 1", status);
    }
    const all = await list();
    expect([...all.due, ...all.overdue]).toEqual([]);
  });

  it("lists an invalid dose as needing a repeat, and drops a given one", async () => {
    const child = await addChild("Early", 100);
    const rows = await db.scheduleRow.findMany({ include: { vaccine: true } });
    const row = (code: string) => rows.find((r) => r.vaccine.code === code && r.doseNo === 1)!.id;
    const give = (scheduleRowId: string, givenOn: string) =>
      db.dose.create({
        data: {
          childId: child.id,
          scheduleRowId,
          givenOn: toDbDate(givenOn),
          site: "Oral",
          givenById: users.NURSE.id,
        },
      });
    await give(row("ROTA"), ago(70));
    await give(row("PENTA"), today);

    const { repeats, overdue } = await list();
    expect(dosesOf(repeats, "Early")).toEqual(["Rotavirus Vaccine 1"]);
    expect(dosesOf(overdue, "Early")).not.toContain("Pentavalent 1");
  });

  // The server remembers each child's dates between loads.
  it("picks up a new dose, birth date, schedule or setting on the next load", async () => {
    const child = await addChild("Changing", 100);
    const penta = await db.scheduleRow.findFirstOrThrow({
      where: { doseNo: 1, vaccine: { code: "PENTA" } },
    });
    const overdue = async () => dosesOf((await list()).overdue, "Changing");
    expect(await overdue()).toContain("Pentavalent 1");

    await db.dose.create({
      data: {
        childId: child.id,
        scheduleRowId: penta.id,
        givenOn: toDbDate(ago(50)),
        site: "Left thigh",
        givenById: users.NURSE.id,
      },
    });
    expect(await overdue()).not.toContain("Pentavalent 1");
    expect(await overdue()).toContain("Rotavirus Vaccine 1");

    await db.clinic.updateMany({ data: { settings: { graceDays: 90 } } });
    expect(await overdue()).not.toContain("Rotavirus Vaccine 1");

    await db.clinic.updateMany({ data: { settings: {} } });
    await db.scheduleRow.updateMany({ where: { vaccine: { code: "ROTA" } }, data: { latestDays: 90 } });
    expect(await overdue()).not.toContain("Rotavirus Vaccine 1");

    await db.child.update({ where: { id: child.id }, data: { dob: toDbDate(today) } });
    expect(await overdue()).toEqual([]);
  });
});

describe("catch-up dates", () => {
  const plan = async (childId: string) => {
    const url = `http://localhost:3011/api/children/${childId}/timeline`;
    const response = await getTimeline(new Request(url), params({ id: childId }));
    const body = (await response.json()) as {
      catchUp: { earliestOn: string | null; row: { vaccineCode: string; doseNo: number } }[];
    };
    return new Map(body.catchUp.map((s) => [`${s.row.vaccineCode} ${s.row.doseNo}`, s.earliestOn]));
  };

  it("appears for a late child, spaced by the gaps, and not otherwise", async () => {
    const late = await addChild("Late", 100);
    const dates = await plan(late.id);
    expect(dates.get("PENTA 1")).toBe(today);
    expect(dates.get("PENTA 2")).toBe(addDays(today, 28));
    expect(dates.get("PENTA 3")).toBe(addDays(today, 56));

    const newborn = await addChild("Newborn", 0);
    expect((await plan(newborn.id)).size).toBe(0);
  });
});

describe("calls", () => {
  it("moves a promised visit off the call queue until that date", async () => {
    const first = await addChild("First", 120);
    await addChild("Second", 100);
    expect((await list()).overdue.map((c) => c.name)).toEqual(["First", "Second"]);

    const body = { childId: first.id, outcome: "WILL_COME", nextFollowUp: addDays(today, 3) };
    expect((await call(body)).status).toBe(201);
    const after = (await list()).overdue;
    expect(after.map((c) => c.name)).toEqual(["Second", "First"]);
    expect(after[1]).toMatchObject({ callState: "WAITING", lastCall: { outcome: "WILL_COME" } });

    // The date arrives and there is still no dose.
    await db.callLog.updateMany({ data: { nextFollowUp: toDbDate(today) } });
    expect((await list()).overdue[0]).toMatchObject({ name: "First", callState: "FOLLOW_UP" });
  });

  it("needs a date for a promise and a reason for a refusal", async () => {
    const child = await addChild("A", 100);
    expect((await call({ childId: child.id, outcome: "WILL_COME" })).status).toBe(400);
    expect((await call({ childId: child.id, outcome: "REFUSED", note: "" })).status).toBe(400);
    const past = { childId: child.id, outcome: "REACHED", nextFollowUp: ago(1) };
    expect((await call(past)).status).toBe(400);
    const refused = { childId: child.id, outcome: "REFUSED", note: "Wants to wait" };
    expect((await call(refused)).status).toBe(201);
    expect(await db.callLog.count()).toBe(1);
  });

  it("marks a child who moved, and refuses further calls", async () => {
    const child = await addChild("Gone", 100);
    expect((await call({ childId: child.id, outcome: "MOVED_AWAY" })).status).toBe(201);
    expect(await db.child.findUniqueOrThrow({ where: { id: child.id } })).toMatchObject({
      status: "MOVED",
    });
    expect((await list()).overdue).toEqual([]);
    expect((await call({ childId: child.id, outcome: "REACHED" })).status).toBe(409);
  });
});
