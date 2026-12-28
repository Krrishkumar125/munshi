import { expect, test } from "@playwright/test";

test("find an alias, collect, restore and check a running statement", async ({page}) => {
  await page.goto("/#classic");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByText("Khata", { exact: true }).click();
  await page.getByLabel("Find customer").fill("vicky");
  await page.getByRole("button", {name:/Vikram/}).click();
  await page.getByLabel("Payment in rupees").fill("150.25");
  await page.getByText("Review payment").click();
  await expect(page.getByRole("dialog")).toContainText("₹1,999.75");
  await page.getByRole("dialog").getByText("Pakka karo & Save").click();
  await expect(page.locator(".statement")).toContainText("₹1,999.75");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByLabel("Payment in rupees").fill("150.25");
  await page.getByText("Review payment").click();
  await expect(page.getByRole("dialog")).toContainText("matching payment");
  await page.getByText("Cancel", {exact:true}).click();
  const download = page.waitForEvent("download");
  await page.getByText("JSON nikalo").click();
  const file = await download;
  await page.getByText("Khata saaf karo", {exact:true}).click();
  await page.getByRole("dialog").getByRole("button", {name:"Khata saaf karo", exact:true}).click();
  await page.locator('input[type=file]').setInputFiles(await file.path());
  await page.getByText("Replace ledger", {exact:true}).click();
  await page.reload();
  await expect(page.locator(".collect")).toContainText("₹1,999.75");
  await page.getByRole("button", {name:/Vikram/}).click();
  await page.emulateMedia({media:"print"});
  await expect(page.locator(".statement")).toBeVisible();
  await expect(page.locator(".customer:not(.current)").first()).toBeHidden();
  await expect(page.locator(".paymentBox")).toBeHidden();
});

test("reload offline, prepare an entry and confirm once", async ({page, context}) => {
  await page.goto("/#classic");
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await context.setOffline(true);
  await page.reload();
  await page.getByText("Udhaar with quantity").click();
  await expect(page.locator(".confirm")).toContainText("₹120");
  await expect(page.locator(".overview")).toContainText("₹4,270");
  await page.getByText("Pakka karo & Save").click();
  await expect(page.locator(".overview")).toContainText("₹4,390");
  await page.reload();
  await expect(page.locator(".overview")).toContainText("₹4,390");
});

test("protect unreadable originals and stale tabs", async ({page, context}) => {
  await page.goto("/#classic");
  await page.evaluate(() => localStorage.setItem("munshi:v1:ledger", "malformed"));
  await page.reload();
  await expect(page.getByRole("alert")).toContainText("could not be read");
  expect(await page.evaluate(() => localStorage.getItem("munshi:v1:ledger"))).toBe("malformed");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  const second = await context.newPage();
  await second.goto("/#classic");
  await second.getByText("Udhaar with quantity").click();
  await second.getByText("Pakka karo & Save").click();
  await expect(page.getByRole("alert")).toContainText("another tab");
  await page.getByText("Udhaar with quantity").click();
  await page.getByText("Pakka karo & Save").click();
  await expect(page.getByRole("alert")).toContainText("another tab");
  await page.reload();
  await expect(page.locator(".overview")).toContainText("₹4,390");
});

test("show storage failures without confirming the payment", async ({page}) => {
  await page.goto("/#classic");
  await page.evaluate(() => {
    Storage.prototype.setItem = () => { throw new DOMException("Full", "QuotaExceededError"); };
  });
  await page.getByRole("button", {name:/Vikram/}).click();
  await page.getByText("Full amount").click();
  await page.getByText("Review payment").click();
  await page.getByRole("dialog").getByText("Pakka karo & Save").click();
  await expect(page.getByRole("alert")).toContainText("Could not save");
  await expect(page.locator(".statement")).toContainText("Balance due ₹2,150");
  await expect(page.locator(".toast")).toHaveCount(0);
});
