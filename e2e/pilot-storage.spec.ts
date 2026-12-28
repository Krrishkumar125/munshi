import { test, expect, type Page } from "@playwright/test";

const url = "http://127.0.0.1:4174/";
const button = (p: Page, name: string) => p.getByRole("button", { name, exact: true });
async function prepare(p: Page) {
  await p.locator(".row").filter({ hasText: "Station" }).click();
  await button(p, "Udhaar diya").click();
  await p.getByLabel("Rakam", { exact: true }).fill("75");
  await button(p, "Entry jaanchein").click();
}

test("storage denied fails closed, without a temporary ledger or network fallback", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "indexedDB", {
      get() {
        throw new DOMException("Denied", "SecurityError");
      },
    });
  });
  await page.goto(url);
  await expect(page.getByRole("alert")).toContainText("storage");
  await expect(page.locator(".row")).toHaveCount(0);
  await expect(button(page, "Bahi aur backup")).toBeDisabled();
});
test("quota failure keeps the review and a retry only commits once", async ({ page }) => {
  await page.goto(url);
  await prepare(page);
  await page.evaluate(() => {
    const real = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (value, key) {
      if (this.name === "books") {
        IDBObjectStore.prototype.put = real;
        throw new DOMException("Storage full", "QuotaExceededError");
      }
      return real.call(this, value, key);
    };
  });
  await button(page, "Pakka karein").click();
  await expect(page.getByRole("alert")).toContainText("Jagah kam");
  await expect(page.getByRole("dialog")).toContainText("₹715");
  await expect(page.locator(".bill")).toContainText("₹640");
  await button(page, "Pakka karein").click();
  await expect(page.locator(".bill")).toContainText("₹715");
  await page.reload();
  await page.locator(".row").filter({ hasText: "Station" }).click();
  await expect(page.locator(".movement")).toHaveCount(4);
});
test("upgrades the IndexedDB store without touching Classic or re-seeding", async ({ page }) => {
  // Install a v1 database layout containing an already converted pilot snapshot.
  // Classic v1 JSON migration is a separate, owner-controlled file path.
  await page.goto(url);
  await expect(page.locator(".row").first()).toBeVisible();
  const original = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((res, rej) => {
      const req = indexedDB.open("munshi-shop-pilot");
      req.onsuccess = () => res(req.result);
      req.onerror = () => rej(req.error);
    });
    const state = await new Promise<any>((res, rej) => {
      const r = db.transaction("books").objectStore("books").get("active");
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    db.close();
    return state;
  });
  const staging = await page.context().newPage();
  // A static non-HTML asset on the same disposable local test origin opens no database.
  await staging.goto(url + "sw.js");
  await page.close();
  const id = await staging.evaluate(async (state) => {
    localStorage.setItem("munshi:v1:ledger", "do not touch");
    await new Promise<void>((res, rej) => {
      const del = indexedDB.deleteDatabase("munshi-shop-pilot");
      del.onsuccess = () => res();
      del.onerror = () => rej(del.error);
    });
    state.book.shop = "Upgrade Trial";
    state.revision = 7;
    return new Promise<string>((res, rej) => {
      const req = indexedDB.open("munshi-shop-pilot", 1);
      req.onupgradeneeded = () => {
        req.result.createObjectStore("books").put(state, "active");
      };
      req.onsuccess = () => {
        req.result.close();
        res(state.book.shopId);
      };
      req.onerror = () => rej(req.error);
    });
  }, original);
  await staging.goto(url);
  await expect(staging.locator(".shop")).toContainText("Upgrade Trial");
  expect(await staging.evaluate(() => localStorage.getItem("munshi:v1:ledger"))).toBe("do not touch");
  await prepare(staging);
  await button(staging, "Pakka karein").click();
  await expect(staging.locator(".bill")).toContainText("₹715");
  const after = await staging.evaluate(
    async () =>
      new Promise((resolve) => {
        const req = indexedDB.open("munshi-shop-pilot");
        req.onsuccess = () => {
          const db = req.result,
            read = db.transaction("books").objectStore("books").get("active");
          read.onsuccess = () => {
            resolve([db.version, read.result.revision, read.result.book.shopId]);
            db.close();
          };
        };
      }),
  );
  expect(after).toEqual([2, 8, id]);
});
test("switching books in another tab stops an obsolete confirmation", async ({ page, context }) => {
  await page.goto(url);
  await prepare(page);
  const other = await context.newPage();
  await other.goto(url);
  await button(other, "Bahi aur backup").click();
  await button(other, "Nayi bahi").click();
  await other.getByLabel("Kalpanik dukaan ka naam").fill("Sample store");
  await other.getByRole("checkbox").check();
  await button(other, "Bahi badlein").click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("Bahi badal gayi");
  await expect(button(page, "Pakka karein")).toBeDisabled();
  await page.reload();
  await expect(page.locator(".shop")).toContainText("Sample store");
  await expect(page.locator(".row")).toHaveCount(0);
});
test("a reused intent is refused even at a fresh revision and after reload", async ({ page }) => {
  await page.goto(url);
  for (const updated of ["Bus stop", "Wrong label"]) {
    await page.locator(".row").first().click();
    await page.evaluate(
      () => Object.defineProperty(crypto, "randomUUID", { value: () => "deliberately-retried" }) && true,
    );
    await page.locator(".profile").click();
    await page.getByLabel(/Niji pehchaan/).fill(updated);
    await button(page, "Khata jaanchein").click();
    await button(page, "Badlaav pakka karein").click();
    if (updated === "Bus stop") await expect(page.locator(".profile")).toContainText("Bus stop");
    else await expect(page.getByRole("dialog").getByRole("alert")).toBeVisible();
    await page.reload();
    await expect(page.locator(".row").first()).toContainText("Bus stop");
  }
});
