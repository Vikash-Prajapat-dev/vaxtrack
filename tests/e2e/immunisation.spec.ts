// The journey from SPEC.md section 10, clicked through in a real browser.
import { expect, test, type Page } from "@playwright/test";
import { writeFileSync } from "node:fs";
import { addDays, formatDay, todayInKolkata } from "../../src/lib/dates";
import { ACCOUNTS, PASSWORD } from "./accounts";

const DAY_MS = 86_400_000;
const AREA = "E2E Village";
const NAME = "E2E Newborn";
const BIRTH_DOSES = ["BCG, dose 1", "Hepatitis B (birth dose), dose 0", "Oral Polio Vaccine, dose 0"];
const SIX_WEEK_DOSES = [
  "Oral Polio Vaccine, dose 1",
  "Pentavalent, dose 1",
  "Rotavirus Vaccine, dose 1",
  "Fractional Inactivated Polio Vaccine, dose 1",
  "Pneumococcal Conjugate Vaccine, dose 1",
];

async function signIn(page: Page, who: keyof typeof ACCOUNTS) {
  await page.context().clearCookies();
  await page.goto("/login");
  await expect(page).toHaveTitle(/VaxTrack/);
  await page.getByLabel("Phone number").fill(ACCOUNTS[who].phone);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/dashboard");
}

const doseRow = (page: Page, label: string) =>
  page.getByRole("listitem").filter({ has: page.getByText(label, { exact: true }) });

async function recordDose(page: Page, label: string) {
  const row = doseRow(page, label);
  await row.getByRole("button", { name: "Record dose" }).click();
  await row.getByRole("button", { name: "Save" }).click();
  await expect(row.getByText("Done", { exact: true })).toBeVisible();
}

const overdueList = (page: Page) => page.goto(`/due?list=overdue&area=${encodeURIComponent(AREA)}`);

test("newborn: register, vaccinate, fall overdue, call, vaccinate, print the card", async ({
  page,
}) => {
  const born = todayInKolkata();
  let childUrl = "";

  await test.step("register a newborn", async () => {
    await signIn(page, "desk");
    await page.goto("/children/new");
    await page.getByLabel("Child's name").fill(NAME);
    await page.getByLabel("Date of birth").fill(born);
    await page.getByLabel("Sex").selectOption("FEMALE");
    await page.getByLabel("Area or locality").fill(AREA);
    await page.getByLabel("Parent or guardian", { exact: true }).fill("E2E Guardian");
    await page.getByLabel("Guardian's phone").fill("9000000099");
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Register a child" }).click();
    await page.waitForURL(/\/children\/(?!new)[^/]+$/);
    childUrl = new URL(page.url()).pathname;
    await expect(page.getByRole("heading", { name: NAME })).toBeVisible();
  });

  await test.step("record the birth doses and see the next due date", async () => {
    await signIn(page, "nurse");
    await page.goto(childUrl);
    for (const label of BIRTH_DOSES) await recordDose(page, label);
    const next = doseRow(page, "Pentavalent, dose 1");
    await expect(next.getByText(`From ${formatDay(addDays(born, 42), "en")}`)).toBeVisible();
    await overdueList(page);
    await expect(page.getByRole("link", { name: NAME })).toHaveCount(0);
  });

  await test.step("50 days later the 6-week doses are overdue and on the call list", async () => {
    writeFileSync(process.env.E2E_CLOCK_FILE!, String(50 * DAY_MS));
    await signIn(page, "desk"); // the old session has expired by now
    await overdueList(page);
    await expect(page.getByRole("link", { name: NAME })).toBeVisible();
    await expect(page.getByText("Not called yet")).toBeVisible();
    await page.goto(childUrl);
    const row = doseRow(page, "Pentavalent, dose 1");
    await expect(row.getByText("Overdue", { exact: true })).toBeVisible();
  });

  await test.step("record the call", async () => {
    await overdueList(page);
    await page.getByRole("button", { name: "Record a call" }).click();
    await page.getByLabel("What happened").selectOption("WILL_COME");
    await page.getByLabel("Date they will come").fill(addDays(born, 52));
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText(`Waiting until ${formatDay(addDays(born, 52), "en")}`)).toBeVisible();
  });

  await test.step("record the doses and the child leaves the list", async () => {
    await signIn(page, "nurse");
    await page.goto(childUrl);
    for (const label of SIX_WEEK_DOSES) await recordDose(page, label);
    await overdueList(page);
    await expect(page.getByText("No children in this list.")).toBeVisible();
  });

  await test.step("print the card", async () => {
    await page.goto(childUrl);
    await page.getByRole("link", { name: "Vaccination card" }).click();
    await expect(page.getByRole("heading", { name: "Vaccination card" })).toBeVisible();
    await expect(page.getByRole("cell", { name: "Pentavalent, dose 1" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Print" })).toBeVisible();
    const pdf = await page.pdf({ preferCSSPageSize: true });
    const pages = pdf.toString("latin1").match(/\/Type\s*\/Page\b/g);
    expect(pages, "the card fits on one A5 sheet").toHaveLength(1);
  });
});
