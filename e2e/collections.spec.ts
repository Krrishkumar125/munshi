import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

const pilot = "http://127.0.0.1:4174/";
const demo = pilot + "#collections";
const btn = (p: Page, name: string) => p.getByRole("button", { name, exact: true });
const dialog = (p: Page) => p.getByRole("dialog");
const group = (p: Page, name: string) => p.locator(".c-groups button").filter({ hasText: name });
const total = (p: Page) => p.locator(".c-summary strong");
const station = (p: Page) => p.locator(".open-account").filter({ hasText: "Station" });
const start = async (p: Page) => {
  await p.goto(demo);
  await btn(p, "Demo shuru karein").click();
  await expect(total(p)).toHaveText("₹2,210");
};
const pay = async (p: Page, amount: string, correct = false) => {
  await btn(p, correct ? "Sudhaarein Paise mile ₹640" : "Paise mile").click();
  await p.getByLabel("Rakam", { exact: true }).fill(amount);
  await btn(p, "Entry jaanchein").click();
  await dialog(p).getByRole("checkbox").check();
  await btn(p, correct ? "Sudhaar pakka karein" : "Pakka karein").click();
  await expect(dialog(p)).toHaveCount(0);
};

test("opt in without changing an existing book, set an owner date and pause follow-up", async ({ page }) => {
  await page.goto(pilot);
  await page.locator(".weekly-entry").click();
  await expect(page.locator(".demo-terms")).toContainText("₹0");
  await expect(page.locator(".demo-terms")).toContainText("₹79");
  await page.getByRole("link", { name: "Muft bahi par jaayein" }).click();
  await page.locator(".weekly-entry").click();
  await btn(page, "Demo shuru karein").click();
  await expect(total(page)).toHaveText("₹0");
  await btn(page, "Tareekh tay karein").click();
  await expect(total(page)).toHaveText("₹3,880");
  const row = page.locator(".c-row").filter({ hasText: "Station" });
  await row.locator(".plan").click();
  const date = page.getByLabel(/Vaade ki tareekh/);
  await date.fill((await date.getAttribute("min"))!);
  await page.getByLabel("Apne liye likhein").fill("Niji 1234");
  await btn(page, "Note rakhein").click();
  await btn(page, "Vaapas").click();
  await expect(total(page)).toHaveText("₹3,240");
  await group(page, "Vaade").click();
  await expect(total(page)).toHaveText("₹640");
  await btn(page, "Yaad dilaayein").click();
  await expect(page.locator(".c-message")).not.toContainText("1234");
  await btn(page, "Band karein").click();
  await station(page).click();
  await page.locator(".private").click();
  await btn(page, "Rok rakha hai").click();
  await btn(page, "Note rakhein").click();
  await page.goBack();
  await expect(total(page)).toHaveText("₹0");
  await group(page, "Roke hue").click();
  await expect(total(page)).toHaveText("₹640");
  await expect(page.locator(".remind")).toHaveCount(0);
  await page.reload();
  await expect(group(page, "Roke hue")).toContainText("1");
});

test("a Hindi reminder is previewed before sharing, cancelled or copied for just one customer", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "share", {
      value: async ({ text }: { text: string }) => {
        document.documentElement.dataset.sent = text;
        throw new DOMException("Cancelled", "AbortError");
      },
    });
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async () => {
          throw Error("denied");
        },
      },
    });
  });
  await page.setViewportSize({ width: 320, height: 680 });
  await start(page);
  await expect(page.locator(".remind")).toHaveCount(2);
  await group(page, "Roke hue").click();
  await expect(page.locator(".c-list")).toContainText("Market");
  await expect(page.locator(".remind")).toHaveCount(0);
  await btn(page, "हिन्दी").click();
  await group(page, "वादे").click();
  await page.getByLabel("ग्राहक खोजें").fill("रमेश");
  await btn(page, "याद दिलाएँ").click();
  const text = await page.locator(".c-message").innerText();
  expect(text).toContain("नमस्ते रमेश");
  expect(text).toContain("₹640");
  expect(text).not.toMatch(/680|मार्केट|स्टेशन|सुनीता|Station|Sunita|demo-/);
  expect(await page.locator("html").getAttribute("data-sent")).toBeNull();
  await btn(page, "शेयर मेन्यू").click();
  await expect(dialog(page)).toContainText("शेयर रद्द हुआ");
  await expect(page.locator("html")).toHaveAttribute("data-sent", text);
  await btn(page, "कॉपी करें").click();
  await expect(page.locator("textarea")).toHaveValue(text);
  await btn(page, "बंद करें").click();
  await expect(total(page)).toHaveText("₹640");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("receipt removes a row, a linked correction brings it back, and filters survive", async ({ page }) => {
  await start(page);
  await btn(page, "Aaj tak").click();
  await expect(total(page)).toHaveText("₹1,890");
  await page.getByLabel("Graahak khojein").fill("Station");
  await station(page).click();
  await pay(page, "640");
  await btn(page, "Vaapas").click();
  await expect(total(page)).toHaveText("₹0");
  await expect(page.getByLabel("Graahak khojein")).toHaveValue("Station");
  await expect(btn(page, "Aaj tak")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".remind")).toHaveCount(0);
  await page.locator("a.to-books").click();
  await page.locator(".row").filter({ hasText: "Station" }).click();
  await pay(page, "600.50", true);
  await expect(page.locator(".bill h1")).toHaveText("₹39.50");
  await page.goto(demo);
  await expect(total(page)).toHaveText("₹1,609.50");
  await station(page).click();
  await page.reload();
  await station(page).click();
  await btn(page, "Vaapas").click();
  await expect(total(page)).toHaveText("₹1,609.50");
  await btn(page, "Tareekh").click();
  await page.getByLabel("Kab tak").fill("2020-05-01");
  await expect(total(page)).toHaveText("₹0");
  await page.getByLabel("Kab tak").fill("");
  await expect(page.getByRole("alert")).toContainText("Tareekh jaanchein");
});

test("a second tab invalidates an open preview before copy even without broadcast", async ({
  page,
  context,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "BroadcastChannel", { value: undefined });
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async () => {
          document.documentElement.dataset.copied = "yes";
        },
      },
    });
  });
  await start(page);
  const other = await context.newPage();
  await other.goto(pilot);
  await other.locator(".row").filter({ hasText: "Station" }).click();
  await page.locator(".c-row").filter({ hasText: "Station" }).locator(".remind").click();
  await expect(page.locator(".c-message")).toContainText("₹640");
  await pay(other, "600");
  await btn(page, "Copy karein").click();
  await expect(btn(page, "Dobara kholen")).toBeVisible();
  await expect(page.locator(".c-message")).toHaveCount(0);
  expect(await page.locator("html").getAttribute("data-copied")).toBeNull();
  await btn(page, "Dobara kholen").click();
  await expect(station(page)).toContainText("₹40");
  await other.close();
});

test("offline access expires at Indian midnight, the free book and backup stay usable", async ({
  page,
  context,
}) => {
  await page.clock.setFixedTime(new Date("2026-12-28T10:00:00Z"));
  await start(page);
  await page.locator(".expiry").click();
  await expect(dialog(page)).toContainText("26 Jan 2027");
  await btn(page, "Theek hai").click();
  await expect(page.getByText("Offline bhi chalega")).toBeVisible();
  await context.setOffline(true);
  await page.clock.setFixedTime(new Date("2027-01-26T18:29:59Z"));
  await page.reload();
  await page.locator(".remind").first().click();
  await expect(page.locator(".c-message")).toBeVisible();
  await page.clock.setFixedTime(new Date("2027-01-26T18:30:00Z"));
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.locator(".c-message")).toHaveCount(0);
  await expect(page.locator(".c-expired")).toContainText("Demo khatam hua");
  await page.getByRole("link", { name: "Muft bahi par jaayein" }).click();
  await page.locator(".row").filter({ hasText: "Station" }).click();
  await pay(page, "100");
  await btn(page, "Parchi").click();
  await expect(page.locator(".slip")).toContainText("₹540");
  await btn(page, "Band karein").click();
  await btn(page, "Bahi aur backup").click();
  const wait = page.waitForEvent("download");
  await btn(page, "Backup download karein").click();
  const raw = await readFile(await (await wait).path(), "utf8");
  expect(raw).not.toContain('"passes"');
  expect(JSON.parse(raw).book.accounts[0].follow.state).toBe("promise");
  await btn(page, "Band karein").click();
  await page.goto(demo);
  await btn(page, "Demo phir shuru karein").click();
  await expect(station(page)).toContainText("₹540");
  await page.reload();
  await expect(total(page)).toHaveText("₹2,110");
});

test("restored shops do not inherit demos, long lists restore scroll, focus and search", async ({ page }) => {
  await start(page);
  await btn(page, "Bahi aur backup").click();
  const customers = Array.from({ length: 32 }, (_, i) => ({ id: "c" + i, name: "Shop " + (100 + i) }));
  const entries = customers.map(({ id }) => ({
    id: "e" + id,
    customerId: id,
    direction: "udhaar",
    amountPaise: 10000,
    createdAt: "2025-01-01T01:00:00Z",
  }));
  const raw = JSON.stringify({ version: 1, shopName: "Market", customers, entries });
  await page
    .locator("input[type=file]")
    .setInputFiles({ name: "test.json", mimeType: "application/json", buffer: Buffer.from(raw) });
  await dialog(page).getByRole("checkbox").check();
  await btn(page, "Bahi badlein").click();
  await page.locator(".weekly-entry").click();
  await btn(page, "Demo shuru karein").click();
  await group(page, "Bina tareekh").click();
  await page.getByLabel("Graahak khojein").fill("shop 1");
  const target = page.locator(".open-account").nth(18);
  await target.scrollIntoViewIfNeeded();
  const y = await page.evaluate(() => window.scrollY);
  expect(y).toBeGreaterThan(400);
  await target.click();
  await expect(page.locator(".bill h1")).toHaveText("₹100");
  await btn(page, "Vaapas").click();
  await expect(target).toBeFocused();
  await expect.poll(async () => Math.abs(y - (await page.evaluate(() => window.scrollY)))).toBeLessThan(3);
  await expect(page.getByLabel("Graahak khojein")).toHaveValue("shop 1");
  await btn(page, "Bahi aur backup").click();
  await btn(page, "Pichhli bahi lautaayein").click();
  await dialog(page).getByRole("checkbox").check();
  await btn(page, "Bahi badlein").click();
  await page.locator(".weekly-entry").click();
  await expect(total(page)).toHaveText("₹2,210");
});

test("plan from a private note and find a promise outside this week without sending early", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2026-12-28T10:00:00Z"));
  await page.goto(pilot);
  await page.locator(".row").filter({ hasText: "Station" }).click();
  await page.locator(".private").click();
  await btn(page, "Niji note").click();
  await page.getByLabel("Apne liye likhein").fill("private context");
  await btn(page, "Note rakhein").click();
  await expect(dialog(page)).toHaveCount(0);
  await page.goto(demo);
  await btn(page, "Demo shuru karein").click();
  await btn(page, "Tareekh tay karein").click();
  await page.getByLabel("Graahak khojein").fill("Station");
  await btn(page, "Tareekh chunein").click();
  await expect(page.getByLabel("Apne liye likhein")).toHaveValue("private context");
  await page.getByLabel(/Vaade ki tareekh/).fill("2027-01-16");
  await btn(page, "Note rakhein").click();
  await btn(page, "Vaapas").click();
  await group(page, "Vaade").click();
  await expect(total(page)).toHaveText("₹0");
  await expect(page.locator(".see-later")).toContainText("1");
  await page.locator(".see-later").click();
  await expect(page.getByLabel("Kab tak")).toHaveValue("2027-01-16");
  await expect(total(page)).toHaveText("₹640");
  await expect(page.locator(".remind")).toHaveCount(0);
  await expect(page.locator(".c-list")).not.toContainText("private context");
  await btn(page, "Badlein").click();
  await expect(page.getByLabel("Apne liye likhein")).toHaveValue("private context");
});
