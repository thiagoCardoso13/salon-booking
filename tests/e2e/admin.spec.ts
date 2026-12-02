import { expect, test } from "@playwright/test";
import { E2E_ENV } from "./env";
import { chooseSlot, fillAndConfirm, loginAsOwner, loginAsOwnerOk } from "./helpers";

test("the owner area is locked without a login", async ({ page }) => {
  for (const path of ["/admin", "/admin/services", "/admin/team"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/admin\/login$/);
  }
  await loginAsOwner(page, "not-the-password");
  await expect(page.getByText("Wrong password.")).toBeVisible();
  await expect(page).toHaveURL(/\/admin\/login$/);
});

test("the owner sees a booking, moves it, then cancels it", async ({ page, browser }) => {
  // A client books through the public page.
  const client = await (await browser.newContext()).newPage();
  const { date, time } = await chooseSlot(client, "first");
  await fillAndConfirm(client, "Agenda Client", "agenda.client@example.com");
  await expect(client.getByText("Your booking is confirmed.")).toBeVisible();
  await client.context().close();

  // The owner finds it in the agenda.
  await loginAsOwnerOk(page, E2E_ENV.OWNER_PASSWORD);
  await page.goto(`/admin?date=${date}`);
  const row = page.getByRole("listitem").filter({ hasText: "Agenda Client" });
  await expect(row).toBeVisible();
  await expect(row).toContainText(time);

  // Move it to the last free time that day.
  await row.getByRole("link", { name: "Move" }).click();
  await page.getByRole("link", { name: new RegExp(`^\\w{3} ${Number(date.slice(8))} \\w{3}$`) }).click();
  const slots = page.getByRole("button", { name: /^\d{2}:\d{2}$/ });
  await expect(slots.first()).toBeVisible();
  const newTime = (await slots.last().textContent())!.trim();
  await slots.last().click();

  await expect(page).toHaveURL(/\/admin\?date=/);
  const moved = page.getByRole("listitem").filter({ hasText: "Agenda Client" });
  await expect(moved).toContainText(newTime);

  // Cancel it; the agenda empties for that booking.
  page.once("dialog", (d) => d.accept());
  await moved.getByRole("button", { name: "Cancel" }).click();
  // Role queries only see visible elements: React keeps a hidden copy of streamed content in the HTML.
  await expect(page.getByRole("listitem").filter({ hasText: "Agenda Client" })).toHaveCount(0);
});

test("a day off removes that day from the public page, and removing it brings it back", async ({ page, browser }) => {
  const publicPage = await (await browser.newContext()).newPage();
  const { date } = await chooseSlot(publicPage, "first");
  await publicPage.context().close();

  await loginAsOwnerOk(page, E2E_ENV.OWNER_PASSWORD);
  await page.goto("/admin/team");
  await page.getByRole("link", { name: /Ana/ }).click();
  await page.getByLabel("Day off date").fill(date);
  await page.getByRole("button", { name: "Add day off" }).click();
  await expect(page.getByRole("button", { name: `Remove ${date}` })).toBeVisible();

  const dayLink = new RegExp(`^\\w{3} ${Number(date.slice(8))} \\w{3}$`);
  const check = await browser.newContext();
  const pub = await check.newPage();
  await pub.goto("/book");
  await pub.getByRole("link", { name: /Haircut/ }).click();
  const people = pub.locator("main li a");
  await people.filter({ hasText: "Ana" }).click();
  await expect(pub.getByRole("link", { name: dayLink })).toHaveCount(0);

  await page.getByRole("button", { name: `Remove ${date}` }).click();
  await expect(page.getByRole("button", { name: `Remove ${date}` })).toHaveCount(0);
  await pub.reload();
  await expect(pub.getByRole("link", { name: dayLink })).toBeVisible();
  await check.close();
});

test("the reminder cron needs its secret", async ({ request }) => {
  expect((await request.get("/api/cron/reminders")).status()).toBe(401);
  expect((await request.get("/api/cron/reminders", { headers: { Authorization: "Bearer wrong" } })).status()).toBe(401);
  const ok = await request.get("/api/cron/reminders", { headers: { Authorization: `Bearer ${E2E_ENV.CRON_SECRET}` } });
  expect(ok.status()).toBe(200);
  expect(Object.keys(await ok.json()).sort()).toEqual(["checked", "failed", "sent", "skipped"]);
});
