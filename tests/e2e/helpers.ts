import { expect, type Page } from "@playwright/test";

const DAY = /^[A-Z][a-z]{2} \d{1,2} [A-Z][a-z]{2}$/; // "Tue 8 Dec"
const TIME = /^\d{2}:\d{2}$/; // "10:30"

export interface Chosen {
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  confirmUrl: string;
}

/**
 * Walks the public flow up to the confirm page: first service, first person, a free day, and a time.
 * It uses the second free day, because today may have only one or two times left and booking
 * one could make the whole day disappear from the list.
 */
export async function chooseSlot(page: Page, which: "first" | "last" = "first"): Promise<Chosen> {
  await page.goto("/book");
  await page.getByRole("link", { name: /Haircut/ }).click();
  await page.locator("main li a").first().click();

  const day = page.getByRole("link", { name: DAY }).nth(1);
  await expect(day).toBeVisible();
  const date = new URL((await day.getAttribute("href"))!, page.url()).searchParams.get("date")!;
  await day.click();

  const slots = page.getByRole("link", { name: TIME });
  await expect(slots.first()).toBeVisible();
  const slot = which === "first" ? slots.first() : slots.last();
  const time = (await slot.textContent())!.trim();
  const confirmUrl = new URL((await slot.getAttribute("href"))!, page.url()).toString();
  await slot.click();
  await expect(page.getByRole("heading", { name: "Confirm your booking" })).toBeVisible();
  return { date, time, confirmUrl };
}

export async function fillAndConfirm(page: Page, name: string, email: string) {
  await page.getByLabel("Your name").fill(name);
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Confirm booking" }).click();
}

export async function loginAsOwner(page: Page, password: string) {
  await page.goto("/admin/login");
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
}

/** Logs in and waits until the agenda is shown, so later navigation already has the session. */
export async function loginAsOwnerOk(page: Page, password: string) {
  await loginAsOwner(page, password);
  await expect(page).toHaveURL(/\/admin$/);
}
