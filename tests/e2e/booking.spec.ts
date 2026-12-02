import { expect, test } from "@playwright/test";
import { chooseSlot, fillAndConfirm } from "./helpers";

test("a client books a slot, sees it taken, cancels, and gets it back", async ({ page }) => {
  const { date, time } = await chooseSlot(page);
  await fillAndConfirm(page, "E2E Client", "e2e.client@example.com");

  await expect(page.getByText("Your booking is confirmed.")).toBeVisible();
  await expect(page.getByText("E2E Client")).toBeVisible();
  const bookingUrl = page.url();
  expect(bookingUrl).toMatch(/\/booking\/[0-9a-f-]{36}$/);

  // The slot is gone from the public list.
  await page.goto("/book");
  await page.getByRole("link", { name: /Haircut/ }).click();
  await page.locator("main li a").first().click();
  await page.getByRole("link", { name: new RegExp(`^\\w{3} ${Number(date.slice(8))} \\w{3}$`) }).click();
  await expect(page.getByRole("link", { name: time, exact: true })).toHaveCount(0);

  // Cancel with the private link; the slot returns.
  await page.goto(bookingUrl);
  await page.getByRole("button", { name: "Cancel this booking" }).click();
  await expect(page.getByText("This booking was cancelled.")).toBeVisible();

  await page.goBack({ waitUntil: "load" }).catch(() => {});
  await page.goto("/book");
  await page.getByRole("link", { name: /Haircut/ }).click();
  await page.locator("main li a").first().click();
  await page.getByRole("link", { name: new RegExp(`^\\w{3} ${Number(date.slice(8))} \\w{3}$`) }).click();
  await expect(page.getByRole("link", { name: time, exact: true })).toBeVisible();
});

test("the form explains what is wrong", async ({ page }) => {
  await chooseSlot(page, "last");
  await page.getByRole("button", { name: "Confirm booking" }).click();
  await expect(page.getByText("Enter your name")).toBeVisible();
  await expect(page.getByText("Enter a valid email")).toBeVisible();
});

test("two clients race for one slot and only one gets it", async ({ browser }) => {
  const a = await (await browser.newContext()).newPage();
  const b = await (await browser.newContext()).newPage();

  const { confirmUrl } = await chooseSlot(a, "last");
  await b.goto(confirmUrl);
  await expect(b.getByRole("heading", { name: "Confirm your booking" })).toBeVisible();

  // Both forms are open on the same slot. A submits first, then B.
  await a.getByLabel("Your name").fill("Client A");
  await a.getByLabel("Email").fill("a@example.com");
  await b.getByLabel("Your name").fill("Client B");
  await b.getByLabel("Email").fill("b@example.com");

  await a.getByRole("button", { name: "Confirm booking" }).click();
  await expect(a.getByText("Your booking is confirmed.")).toBeVisible();

  await b.getByRole("button", { name: "Confirm booking" }).click();
  await expect(b.getByText("that time was just taken", { exact: false })).toBeVisible();
  await expect(b.getByRole("link", { name: "Choose another time" })).toBeVisible();

  await a.context().close();
  await b.context().close();
});
