import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
const v1 = JSON.parse(readFileSync(new URL("../tests/fixtures/pilot-v1.json", import.meta.url), "utf8"));

const url = "http://127.0.0.1:4174/";
const btn = (p: Page, name: string) => p.getByRole("button", { name, exact: true });
const modal = (p: Page) => p.getByRole("dialog");
const close = (p: Page) => btn(p, "Band karein").click();
const files = (p: Page) => btn(p, "Bahi aur backup").click();
const station = (p: Page) => p.locator(".row").filter({ hasText: "Station" }).click();
const confirm = (p: Page) => btn(p, "Pakka karein");
const balance = (p: Page) => p.getByRole("heading", { level: 1 });
const upload = (p: Page, raw: string) =>
  p
    .locator("input[type=file]")
    .setInputFiles({ name: "test.json", mimeType: "application/json", buffer: Buffer.from(raw) });
async function review(p: Page, amount: string, kind = "Udhaar diya") {
  await btn(p, kind).click();
  await p.getByLabel("Rakam", { exact: true }).fill(amount);
  await btn(p, "Entry jaanchein").click();
}
async function check(p: Page) {
  await modal(p).getByRole("checkbox").check();
}
async function restore(p: Page, raw: string) {
  await files(p);
  await upload(p, raw);
  await expect(modal(p)).toContainText("Backup jaanchein");
  await check(p);
  await btn(p, "Bahi badlein").click();
  await expect(modal(p)).toHaveCount(0);
}
async function download(p: Page) {
  await files(p);
  const wait = p.waitForEvent("download");
  await btn(p, "Backup download karein").click();
  const d = await wait;
  const raw = await readFile(await d.path(), "utf8");
  await close(p);
  return raw;
}

test("linked correction changes the original period and later rows, then payment becomes an advance", async ({
  page,
}) => {
  await page.goto(url);
  await station(page);
  await expect(balance(page)).toHaveText("₹640");
  await btn(page, "Sudhaarein Udhaar diya ₹340").click();
  for (const n of "310") await btn(page, n).click();
  await btn(page, "Entry jaanchein").click();
  await expect(modal(page)).toContainText("₹610");
  await btn(page, "Sudhaar pakka karein").click();
  await expect(balance(page)).toHaveText("₹610");
  await expect(page.locator(".movement").nth(1)).toContainText("₹810");
  await expect(page.locator(".movement").first()).toContainText("₹610");
  await page.locator(".movement summary").click();
  await expect(page.locator(".movement s")).toContainText("₹340");
  await btn(page, "Parchi").click();
  await expect(page.locator(".slip")).toContainText("₹310");
  await btn(page, "Aaj").click();
  await expect(page.locator(".slip")).toContainText("₹610");
  await close(page);
  await review(page, "670", "Paise mile");
  await expect(confirm(page)).toBeDisabled();
  await check(page);
  await confirm(page).click();
  await expect(balance(page)).toHaveText("₹60");
  await expect(page.locator(".bill")).toContainText("advance");
  await page.reload();
  await expect(page.locator(".total")).toContainText("₹3,240");
  await expect(page.locator(".advance")).toContainText("₹240");
});

test("opening, Hindi lookup, promise, private statement, cancellation and copy fallback", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "share", {
      value: async ({ text }: { text: string }) => {
        document.documentElement.setAttribute("data-payload", text);
        throw new DOMException("Cancelled", "AbortError");
      },
    });
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async () => {
          throw new Error("disabled");
        },
      },
    });
  });
  await page.setViewportSize({ width: 320, height: 704 });
  await page.goto(url);
  await btn(page, "हिन्दी").click();
  await page.getByLabel("ग्राहक खोजें").fill("रमेश");
  await expect(page.locator(".row")).toHaveCount(2);
  await page.locator(".row").first().click();
  await expect(page.locator(".account")).toContainText("स्टेशन");
  await btn(page, "वापस").click();
  await btn(page, "Hinglish").click();
  await btn(page, "Naya khata").click();
  await page.getByLabel(/Naam · parchi/).fill("Lalit");
  await page.getByLabel(/Niji pehchaan/).fill("Red Shop");
  await page.getByLabel("Shuruaati rakam").fill("४००");
  await btn(page, "Khata jaanchein").click();
  await btn(page, "Khata kholen").click();
  await expect(balance(page)).toHaveText("₹400");
  await page.locator(".private").click();
  await page.getByLabel("Apne liye likhein").fill("no phone 9999999999");
  await btn(page, "Note rakhein").click();
  await expect(page.locator(".private")).toContainText("Vaada");
  await expect(balance(page)).toHaveText("₹400");
  await btn(page, "Parchi").click();
  await btn(page, "Aaj").click();
  await expect(page.locator(".slip")).toContainText("+ ₹0");
  await btn(page, "Tareekh chunein").click();
  await page.getByLabel("Kab tak").fill("2022-10-02");
  await expect(modal(page).getByRole("alert")).toBeVisible();
  await btn(page, "7 din").click();
  await btn(page, "Share menu").click();
  await expect(modal(page)).toContainText("Share radd hua");
  await btn(page, "Copy karein").click();
  const text = await page.locator("textarea").inputValue();
  expect(text).toContain("Lalit");
  expect(text).not.toMatch(/Red Shop|phone|999|Ramesh|Vaada|Station/);
  expect(await page.locator("html").getAttribute("data-payload")).toBe(text);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("stage Classic, export to a clean profile, compare every record and total, roll back and erase", async ({
  page,
  browser,
}) => {
  await page.goto(url);
  await files(page);
  await upload(page, JSON.stringify(v1));
  await expect(modal(page)).toContainText("2 graahak");
  await expect(modal(page)).toContainText("₹640");
  await expect(modal(page)).toContainText("₹60");
  await expect(btn(page, "Bahi badlein")).toBeDisabled();
  await check(page);
  await btn(page, "Bahi badlein").click();
  await expect(page.locator(".row")).toHaveCount(2);
  const exported = await download(page);
  expect(exported).not.toMatch(/PRIVATE|runs|settings/);
  const clean = await browser.newContext();
  try {
    const other = await clean.newPage();
    await other.goto(url);
    await expect(other.locator(".row")).toHaveCount(8);
    await restore(other, exported);
    const fresh = JSON.parse(await download(other));
    const original = JSON.parse(exported);
    expect(fresh.book).toEqual(original.book);
    expect(fresh.totals).toEqual(original.totals);
    expect(fresh.book.events.map((e: { id: string }) => e.id)).toEqual(["one", "two", "three", "four"]);
    expect(fresh.totals.accounts).toEqual([
      { id: "station", count: 3, balance: 64000 },
      { id: "market", count: 1, balance: -6000 },
    ]);
    await files(other);
    await btn(other, "Pichhli bahi lautaayein").click();
    await check(other);
    await btn(other, "Bahi badlein").click();
    await expect(other.locator(".row")).toHaveCount(8);
    await files(other);
    await btn(other, "Bahi mitaayein").click();
    await expect(btn(other, "Hamesha ke liye mitaayein")).toBeDisabled();
    await check(other);
    await btn(other, "Hamesha ke liye mitaayein").click();
    await expect(modal(other)).toHaveCount(0);
    await other.reload();
    await expect(other.locator(".people")).toContainText("Pehla khata");
    await files(other);
    await expect(btn(other, "Pichhli bahi lautaayein")).toHaveCount(0);
  } finally {
    await clean.close();
  }
});

test("duplicates, truncation, unsupported files and aborted migration never switch active books", async ({
  page,
}) => {
  await page.goto(url);
  const before = JSON.parse(await download(page)).book;
  await files(page);
  for (const raw of [
    '{"ledger":',
    '{"schema":99}',
    JSON.stringify({ ...v1.ledger, entries: [...v1.ledger.entries, v1.ledger.entries[0]] }),
    JSON.stringify({ ...v1, totalOutstandingInr: 580 }),
  ]) {
    await upload(page, raw);
    await expect(modal(page).getByRole("alert")).toBeVisible();
    await expect(btn(page, "Bahi badlein")).toHaveCount(0);
  }
  await upload(page, JSON.stringify(v1));
  await check(page);
  await page.evaluate(() => {
    const real = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (value, key) {
      const r = real.call(this, value, key);
      if (this.name === "books") {
        this.transaction.abort();
        IDBObjectStore.prototype.put = real;
      }
      return r;
    };
  });
  await btn(page, "Bahi badlein").click();
  await expect(modal(page).getByRole("alert")).toBeVisible();
  await page.reload();
  expect(JSON.parse(await download(page)).book).toEqual(before);
});

test("two concurrent tabs without broadcasts, racing clicks and a deliberate second sale", async ({
  page,
  context,
}) => {
  await context.addInitScript(() => Object.defineProperty(window, "BroadcastChannel", { value: undefined }));
  const other = await context.newPage();
  await Promise.all(
    [page, other].map(async (p) => {
      await p.goto(url);
      await station(p);
      await review(p, "65");
    }),
  );
  await Promise.all(
    [page, other].map((p) =>
      confirm(p).evaluate((b) => {
        (b as HTMLElement).click();
        (b as HTMLElement).click();
      }),
    ),
  );
  await expect
    .poll(async () => (await page.getByRole("alert").count()) + (await other.getByRole("alert").count()))
    .toBe(1);
  const loser = (await page.getByRole("alert").count()) ? page : other;
  await expect(loser.getByRole("alert")).toContainText("Bahi badal gayi");
  await expect(confirm(loser)).toHaveCount(0);
  await other.close();
  await page.reload();
  await station(page);
  await expect(balance(page)).toHaveText("₹705");
  await review(page, "65");
  await expect(confirm(page)).toBeDisabled();
  await check(page);
  await confirm(page).click();
  await expect(balance(page)).toHaveText("₹770");
  expect(
    JSON.parse(await download(page)).book.events.filter((e: { amount: number }) => e.amount === 6500),
  ).toHaveLength(2);
});

test("no hosted services, no microphone, no share target and an offline reload/write/export", async ({
  page,
  context,
}) => {
  const external: string[] = [];
  context.on("request", (r) => {
    if (
      !r.url().startsWith("blob:") &&
      (!r.url().startsWith(url) || r.method() !== "GET" || r.url().includes("?"))
    )
      external.push(r.url());
  });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "share", { value: undefined });
    localStorage.setItem("munshi:v1:settings", JSON.stringify({ backendUrl: "https://unused.invalid" }));
  });
  await page.goto(url);
  await expect(page.getByText("Offline bhi chalega")).toBeVisible();
  await context.setOffline(true);
  await page.reload();
  await station(page);
  await expect(page.getByText(/Bolein|Voice|Mic/)).toHaveCount(0);
  await review(page, "85");
  await confirm(page).click();
  await expect(balance(page)).toHaveText("₹725");
  await btn(page, "Parchi").click();
  await expect(btn(page, "Share menu")).toHaveCount(0);
  await expect(btn(page, "Copy karein")).toBeEnabled();
  await close(page);
  const raw = await download(page);
  expect(JSON.parse(raw).totals.due).toBe(396500);
  expect(raw).not.toMatch(/unused.invalid|backendUrl/);
  expect(external).toEqual([]);
});

test("private search, mixed Hindi lookup, duplicate labels and optional promise dates", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 600 });
  await page.goto(url);
  const search = page.getByLabel("Graahak khojein");
  await search.fill("रमेश Station");
  await expect(page.locator(".row")).toHaveCount(1);
  await search.fill("Station");
  await btn(page, "Naya khata").click();
  const name = page.getByLabel(/Naam · parchi/);
  await expect(name).toHaveValue("");
  await name.fill("Ramesh");
  await page.getByLabel(/Niji pehchaan/).fill("Sta\u200btion");
  await expect(modal(page).getByRole("alert")).toBeVisible();
  await expect(btn(page, "Khata jaanchein")).toBeDisabled();
  await page.getByLabel(/Niji pehchaan/).fill("स्टेशन");
  await expect(btn(page, "Khata jaanchein")).toBeDisabled();
  await page.getByLabel(/Niji pehchaan/).fill("Bus stop");
  await page.getByLabel("Shuruaati rakam").fill("०.००");
  await btn(page, "Khata jaanchein").click();
  await btn(page, "Khata kholen").click();
  await expect(balance(page)).toHaveText("₹0");
  await page.locator(".private").click();
  const date = page.getByLabel(/Vaade ki tareekh/);
  const today = (await date.getAttribute("min"))!;
  const offset = (n: number) => new Date(Date.parse(today) + n * 86400000).toISOString().slice(0, 10);
  await date.fill(offset(-1));
  await expect(btn(page, "Note rakhein")).toBeDisabled();
  await date.fill(offset(8));
  await btn(page, "Note rakhein").click();
  await expect(modal(page)).toHaveCount(0);
  await page.locator(".private").click();
  await expect(date).toHaveAttribute("min", today);
  await date.fill(offset(1));
  await btn(page, "Note rakhein").click();
  await expect(modal(page)).toHaveCount(0);
  const saved = JSON.parse(await download(page));
  expect(saved.book.accounts[0].follow.date).toBe(offset(1));
  expect(saved.totals.accounts[0]).toMatchObject({ count: 0, balance: 0 });
});
test("restoring an unchanged file cannot evict the rollback book", async ({ page }) => {
  await page.goto(url);
  await restore(page, JSON.stringify(v1));
  const same = await download(page);
  await files(page);
  await upload(page, JSON.stringify(v1));
  await expect(modal(page).getByRole("alert")).toContainText("pehle se khuli");
  await expect(btn(page, "Bahi badlein")).toHaveCount(0);
  const future = structuredClone(v1.ledger);
  future.entries[0].createdAt = "2999-01-01T00:00:00Z";
  await upload(page, JSON.stringify(future));
  await expect(modal(page).getByRole("alert")).toContainText("aaj ke baad");
  await expect(btn(page, "Bahi badlein")).toHaveCount(0);
  await upload(page, same);
  await check(page);
  await btn(page, "Bahi badlein").click();
  await expect(modal(page).getByRole("alert")).toContainText("pehle se khuli");
  await close(page);
  await files(page);
  await btn(page, "Pichhli bahi lautaayein").click();
  await expect(modal(page)).toContainText("Sharma Kirana");
});

test("large balances keep their paise on the same line in the Hindi directory", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 600 });
  await page.goto(url);
  const shopName = "शिवशक्ति किराना एवं जनरल स्टोर स्टेशन रोड चौक के पास ठाकुरगंज पटना बिहार";
  const legacy = structuredClone(v1.ledger);
  legacy.shopName = shopName;
  legacy.entries = [{ ...legacy.entries[0], amountPaise: 999999999 }];
  await restore(page, JSON.stringify(legacy));
  await btn(page, "हिन्दी").click();
  await expect(page.locator(".total strong")).toHaveText("₹99,99,999.99");
  expect(
    await page
      .locator(".total strong")
      .evaluate((el) => el.getBoundingClientRect().height <= parseFloat(getComputedStyle(el).lineHeight) + 1),
  ).toBe(true);
  await expect(page.locator(".row").first()).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
