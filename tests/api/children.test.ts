// Registering children and recording doses, against a real database.
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { addDays, todayInKolkata, toDbDate } from "@/lib/dates";
import { db } from "@/lib/db";
import { stockList } from "@/server/stock";
import { GET as search, PATCH as patchChild, POST as postChild } from "@/app/api/children/route";
import { GET as getTimeline } from "@/app/api/children/[id]/timeline/route";
import { POST as postDose } from "@/app/api/children/[id]/doses/route";
import { POST as correct } from "@/app/api/doses/[id]/correct/route";
import { POST as postEvent } from "@/app/api/doses/[id]/adverse-events/route";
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

beforeEach(async () => {
  await resetDatabase();
  users = await createRoleUsers();
  await createClinic();
  await loadSeedSchedule();
  signInAs(users.NURSE);
});

afterAll(async () => {
  await resetDatabase();
  await db.$disconnect();
});

const details = (over: object = {}) => ({
  name: "Test Child",
  dob: ago(100),
  sex: "FEMALE",
  guardianName: "Test Guardian",
  guardianPhone: "+91 00000-12345",
  area: "Ward 1",
  consent: true,
  ...over,
});

async function register(over: object = {}) {
  const response = await postChild(request("POST", details(over)), params());
  expect(response.status).toBe(201);
  return (await response.json()) as { id: string; regNo: string };
}

async function rowId(vaccine: string, doseNo: number) {
  const row = await db.scheduleRow.findFirstOrThrow({
    where: { doseNo, vaccine: { code: vaccine } },
  });
  return row.id;
}

async function batchFor(vaccine: string, qtyReceived = 10, expiry = addDays(today, 365)) {
  const { id: vaccineId } = await db.vaccine.findUniqueOrThrow({ where: { code: vaccine } });
  return db.batch.create({
    data: { vaccineId, batchNo: `T-${vaccine}-${expiry}`, expiry: toDbDate(expiry), qtyReceived },
  });
}

interface Entry {
  status: string;
  row: { vaccineCode: string; doseNo: number };
  eligibleOn: string | null;
  doses: { id: string; valid: boolean; issues: string[]; events: unknown[] }[];
}

async function statusOf(childId: string, vaccine: string, doseNo: number) {
  const response = await getTimeline(request("GET"), params({ id: childId }));
  const body = (await response.json()) as { entries: Entry[]; history: { reason: string }[] };
  const entry = body.entries.find((e) => e.row.vaccineCode === vaccine && e.row.doseNo === doseNo)!;
  return { ...entry, history: body.history };
}

async function give(childId: string, vaccine: string, doseNo: number, givenOn: string, over = {}) {
  const body = {
    scheduleRowId: await rowId(vaccine, doseNo),
    givenOn,
    site: "Left thigh",
    ...over,
  };
  return postDose(request("POST", body), params({ id: childId }));
}

describe("registration", () => {
  it("numbers the child, tidies the phone and records consent", async () => {
    const child = await register({ abhaNumber: "12-3456-7890-1234" });
    expect(child.regNo).toMatch(/^VT-\d{6}$/);
    const saved = await db.child.findUniqueOrThrow({ where: { id: child.id } });
    expect(saved).toMatchObject({ guardianPhone: "0000012345", abhaNumber: "12345678901234" });
    expect(saved.consentAt).toBeInstanceOf(Date);
    expect(saved.consentNoticeVersion).not.toBe("");
  });

  it("refuses without consent, with a future birth date, or twice", async () => {
    const attempt = async (over: object) =>
      (await postChild(request("POST", details(over)), params())).status;
    expect(await attempt({ consent: false })).toBe(400);
    expect(await attempt({ dob: addDays(today, 1) })).toBe(400);
    await register();
    expect(await attempt({})).toBe(409);
    expect(await attempt({ name: "Test Twin" })).toBe(201);
  });

  it("finds a child by name or phone, and hides one who opted out", async () => {
    const child = await register();
    const find = async (query: string) =>
      (await search(new Request(`http://localhost:3011/api/children?${query}`), params())).json();
    expect(await find("q=test%20ch")).toHaveLength(1);
    expect(await find("q=0000012345")).toHaveLength(1);
    expect(await find("q=nobody")).toHaveLength(0);

    await patchChild(request("PATCH", { id: child.id, status: "OPTED_OUT" }), params());
    expect(await find("q=test")).toHaveLength(0);
    const hidden = new Request("http://localhost:3011/api/children?status=OPTED_OUT");
    expect((await search(hidden, params())).status).toBe(403);
    // Only an admin can bring the record back.
    const back = () => patchChild(request("PATCH", { id: child.id, status: "ACTIVE" }), params());
    expect((await back()).status).toBe(403);
    signInAs(users.ADMIN);
    expect((await back()).status).toBe(200);
  });
});

describe("recording a dose", () => {
  it("marks it done, takes one from stock and opens the next after the gap", async () => {
    const child = await register({ dob: ago(100) });
    const batch = await batchFor("PENTA");
    expect((await statusOf(child.id, "PENTA", 1)).status).toBe("OVERDUE");
    expect((await statusOf(child.id, "PENTA", 2)).status).toBe("NOT_YET_DUE");

    const response = await give(child.id, "PENTA", 1, today, { batchId: batch.id });
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({ valid: true, issues: [], warnings: [] });

    expect((await statusOf(child.id, "PENTA", 1)).status).toBe("DONE");
    expect(await statusOf(child.id, "PENTA", 2)).toMatchObject({
      status: "NOT_YET_DUE",
      eligibleOn: addDays(today, 28),
    });
    expect((await stockList(db)).batches[0]).toMatchObject({ used: 1, remaining: 9 });
  });

  it("records an early dose but asks for a repeat", async () => {
    const child = await register({ dob: ago(100) });
    const early = await give(child.id, "PENTA", 1, addDays(ago(100), 30), { givenElsewhere: true });
    expect(early.status).toBe(201);
    expect(await early.json()).toMatchObject({ valid: false, issues: ["TOO_EARLY"] });
    const entry = await statusOf(child.id, "PENTA", 1);
    expect(entry.status).toBe("OVERDUE");
    expect(entry.doses).toMatchObject([{ valid: false }]);

    expect((await give(child.id, "PENTA", 1, today, { givenElsewhere: true })).status).toBe(201);
    expect((await statusOf(child.id, "PENTA", 1)).status).toBe("DONE");
  });

  it("refuses a second valid dose, and two saves at once", async () => {
    const child = await register();
    const save = () => give(child.id, "PENTA", 1, today, { givenElsewhere: true });
    const both = await Promise.all([save(), save()]);
    expect(both.map((r) => r.status).sort()).toEqual([201, 409]);
    expect((await save()).status).toBe(409);
    expect(await db.dose.count()).toBe(1);
  });

  it("checks the date, the batch and the child", async () => {
    const child = await register({ dob: ago(100) });
    const code = async (response: Promise<Response>) => (await (await response).json()).error?.code;
    const bcg = await batchFor("BCG");
    const old = await batchFor("PENTA", 10, ago(10));

    expect(await code(give(child.id, "PENTA", 1, addDays(today, 1)))).toBe("DATE_IN_FUTURE");
    expect(await code(give(child.id, "PENTA", 1, ago(101)))).toBe("DATE_BEFORE_BIRTH");
    expect(await code(give(child.id, "PENTA", 1, today))).toBe("BATCH_REQUIRED");
    expect(await code(give(child.id, "PENTA", 1, today, { batchId: bcg.id }))).toBe("WRONG_BATCH");
    expect(await code(give(child.id, "PENTA", 1, today, { batchId: old.id }))).toBe("BATCH_EXPIRED");
    // Allowed on a day before the batch expired.
    expect((await give(child.id, "PENTA", 1, ago(20), { batchId: old.id })).status).toBe(201);

    await patchChild(request("PATCH", { id: child.id, status: "MOVED" }), params());
    expect(await code(give(child.id, "BCG", 1, today, { batchId: bcg.id }))).toBe("CHILD_NOT_ACTIVE");
  });

  it("records the dose even when the stock count says none is left", async () => {
    const child = await register();
    const batch = await batchFor("PENTA", 0);
    const response = await give(child.id, "PENTA", 1, today, { batchId: batch.id });
    expect(await response.json()).toMatchObject({ warnings: ["STOCK_NEGATIVE"] });
  });

  it("will not move the birth date past a recorded dose", async () => {
    const child = await register({ dob: ago(100) });
    await give(child.id, "BCG", 1, ago(99), { givenElsewhere: true });
    const response = await patchChild(request("PATCH", { id: child.id, dob: ago(50) }), params());
    expect((await response.json()).error.code).toBe("DOB_AFTER_DOSE");
  });
});

describe("corrections", () => {
  async function recorded() {
    const child = await register({ dob: ago(100) });
    const batch = await batchFor("PENTA");
    const response = await give(child.id, "PENTA", 1, today, { batchId: batch.id });
    return { child, batch, doseId: ((await response.json()) as { id: string }).id };
  }
  const post = (id: string, body: object) => correct(request("POST", body), params({ id }));

  it("replaces a wrong date and keeps the old entry in view", async () => {
    const { child, batch, doseId } = await recorded();
    signInAs(users.DOCTOR);
    const fix = {
      cancel: false,
      reason: "Wrong date typed",
      scheduleRowId: await rowId("PENTA", 1),
      givenOn: ago(5),
      site: "Left thigh",
      batchId: batch.id,
    };
    expect((await post(doseId, fix)).status).toBe(201);
    // The replaced entry cannot be corrected a second time.
    expect((await post(doseId, fix)).status).toBe(409);

    const entry = await statusOf(child.id, "PENTA", 1);
    expect(entry.status).toBe("DONE");
    expect(entry.doses).toHaveLength(1);
    expect(entry.history).toMatchObject([{ reason: "Wrong date typed", was: { givenOn: today } }]);
    expect(await db.dose.count()).toBe(2);
    expect((await stockList(db)).batches[0]).toMatchObject({ used: 1 });
  });

  it("cancels a dose that was never given, returning it to stock", async () => {
    const { child, doseId } = await recorded();
    signInAs(users.DOCTOR);
    expect((await post(doseId, { cancel: true, reason: "Wrong child" })).status).toBe(201);
    expect((await statusOf(child.id, "PENTA", 1)).status).toBe("OVERDUE");
    expect((await stockList(db)).batches[0]).toMatchObject({ used: 0, remaining: 10 });
    expect(await db.dose.count()).toBe(2);
  });

  it("needs a reason", async () => {
    const { doseId } = await recorded();
    signInAs(users.DOCTOR);
    expect((await post(doseId, { cancel: true, reason: " " })).status).toBe(400);
  });

  it("keeps a reaction note with the dose through a correction", async () => {
    const { child, batch, doseId } = await recorded();
    const note = { description: "Mild fever that evening", severity: "MILD" };
    expect((await postEvent(request("POST", note), params({ id: doseId }))).status).toBe(201);

    signInAs(users.DOCTOR);
    await post(doseId, {
      cancel: false,
      reason: "Wrong site",
      scheduleRowId: await rowId("PENTA", 1),
      givenOn: today,
      site: "Right thigh",
      batchId: batch.id,
    });
    expect((await statusOf(child.id, "PENTA", 1)).doses[0]!.events).toHaveLength(1);
  });
});
