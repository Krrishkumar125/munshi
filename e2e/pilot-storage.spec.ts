import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { stage } from "../src/pilot/backup";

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
  await expect(page.getByRole("alert")).toContainText("Bahi badal gayi");
  await expect(button(page, "Pakka karein")).toHaveCount(0);
  await expect(page.locator(".row,.bill,.private")).toHaveCount(0);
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
    else await expect(page.getByRole("alert")).toContainText("Bahi badal gayi");
    await page.reload();
    await expect(page.locator(".row").first()).toContainText("Bus stop");
  }
});

// Mutate only the isolated Playwright profile, never an owner's book.
async function simulateStorage(page: Page, fault: "active" | "prior" | "missing" | "change") {
  return page.evaluate(
    (mode) =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open("munshi-shop-pilot");
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result;
          const tx = db.transaction("books", "readwrite");
          const books = tx.objectStore("books");
          const read = books.get("active");
          read.onsuccess = () => {
            const value = read.result;
            if (mode === "missing") books.delete("active");
            else {
              if (mode === "change") {
                value.revision++;
                value.book.events[0].amount += 7500;
              } else value[mode === "active" ? "book" : "prior"] = { version: 2 };
              books.put(value, "active");
            }
          };
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onabort = () => {
            db.close();
            reject(tx.error);
          };
        };
      }),
    fault,
  );
}
for (const which of ["active", "prior"] as const) {
  test("rescue the intact book without overwriting a damaged " + which + " copy", async ({ page }) => {
    await page.goto(url);
    await button(page, "Bahi aur backup").click();
    await button(page, "Nayi bahi").click();
    await page.getByLabel("Kalpanik dukaan ka naam").fill("Demo Store");
    await page.getByRole("checkbox").check();
    await button(page, "Bahi badlein").click();
    await expect(page.locator(".shop")).toContainText("Demo Store");
    await simulateStorage(page, which);
    await page.reload();
    const valid = which === "active" ? "Sharma Kirana" : "Demo Store";
    await expect(page.locator(".rescue")).toContainText(valid);
    await expect(page.locator(".row")).toHaveCount(0);
    const download = page.waitForEvent("download");
    await page.locator(".rescue .primary").click();
    const raw = await readFile(await (await download).path(), "utf8");
    expect((await stage(raw)).book.shop).toBe(valid);
    await page.reload();
    await expect(page.locator(".rescue")).toContainText(valid);
  });
}
test("missing active record with saved intents never reseeds a demo", async ({ page }) => {
  await page.goto(url);
  await prepare(page);
  await button(page, "Pakka karein").click();
  await expect(page.locator(".bill")).toContainText("₹715");
  await simulateStorage(page, "missing");
  await page.reload();
  await expect(page.getByRole("alert")).toContainText("record nahi mila");
  await expect(page.locator(".row")).toHaveCount(0);
});

test("a stale tab cannot copy, share or download after a missed notification", async ({ page }) => {
  let downloads = 0;
  page.on("download", () => {
    downloads++;
  });
  await page.addInitScript(() => {
    Object.defineProperty(window, "BroadcastChannel", {
      value: class {
        constructor() {
          throw new DOMException("Disabled", "SecurityError");
        }
      },
    });
    const outbound = async () => {
      document.body.dataset.sent = "yes";
    };
    Object.defineProperty(navigator, "share", { value: outbound });
    Object.defineProperty(navigator, "clipboard", { value: { writeText: outbound } });
  });
  for (const label of ["Copy karein", "Share menu", "Backup download karein"]) {
    await page.goto(url);
    if (label.startsWith("Backup")) await button(page, "Bahi aur backup").click();
    else {
      await page.locator(".row").first().click();
      await button(page, "Parchi").click();
    }
    await simulateStorage(page, "change");
    await button(page, label).click();
    await expect(page.getByRole("alert")).toContainText("Bahi badal gayi");
    await expect(page.locator(".slip,.row,textarea")).toHaveCount(0);
    expect(await page.locator("body").getAttribute("data-sent")).toBeNull();
  }
  expect(downloads).toBe(0);
});
