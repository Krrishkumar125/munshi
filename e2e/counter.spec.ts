import { test, expect, type Page } from "@playwright/test";

const key = "munshi:practice:v1";
const saved = (page: Page) => page.evaluate((k) => localStorage.getItem(k), key);
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const select = (page: Page, name: string) => page.locator(".k-row").filter({ hasText: name }).click();
async function typeOnPad(page: Page, digits: string) {
  for (const n of digits) await page.locator(".k-keys").getByRole("button", { name: n, exact: true }).click();
}
async function checkWidth(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}
async function payment(page: Page) {
  await button(page, "Paise mile").click();
  await typeOnPad(page, "200");
  await button(page, "Entry jaanchein").click();
}
test("paired task A: correct the draft, hold a screenshot, catch the repeat and return to filtered accounts", async ({
  page,
  context,
}) => {
  await page.goto("/#counter");
  await checkWidth(page);
  const search = page.getByLabel("Naam se khojein");
  await search.fill("Ramesh");
  await expect(page.locator(".k-row")).toHaveCount(2);
  await expect(page.locator(".k-pad")).toBeHidden();
  await select(page, "Ramesh Station");
  await expect(page.locator(".k-name")).toContainText("₹500");
  await button(page, "Udhaar diya").click();
  await typeOnPad(page, "431");
  await button(page, "Ek ank hataayein").click();
  await typeOnPad(page, "0");
  await button(page, "Entry jaanchein").click();
  const sheet = page.getByRole("dialog");
  await expect(sheet).toContainText("₹930");
  await button(page, "Badlein").click();
  await expect(page.getByLabel("Rakam", { exact: true })).toBeFocused();
  await typeOnPad(page, "340");
  await button(page, "Entry jaanchein").click();
  await expect(sheet).toContainText("₹840");
  expect(await saved(page)).toBeNull();
  await button(page, "Pakka karein").click();
  await expect(page.locator(".k-name")).toContainText("₹840");
  await payment(page);
  await button(page, "Pakka karein").click();
  await expect(page.locator(".k-name")).toContainText("₹640");
  const raw = await saved(page);
  expect(JSON.parse(raw!).entries).toHaveLength(12);
  await button(page, "Bolein ya likhein").click();
  await sheet.getByRole("textbox").fill("Ramesh Station ne 300 ka UPI screenshot bheja payment pending hai");
  await sheet.getByRole("button", { name: "Entry jaanchein" }).click();
  await expect(sheet.getByRole("alert")).toContainText("Koi entry nahi bani");
  await button(page, "Keypad par lautein").click();
  await payment(page);
  await expect(button(page, "Pakka karein")).toBeDisabled();
  await sheet.getByRole("checkbox").check();
  await expect(button(page, "Pakka karein")).toBeEnabled();
  await button(page, "Band karein").click();
  await button(page, "Parchi").click();
  await expect(sheet.locator("dd")).toHaveText(["₹500", "+ ₹340", "− ₹200", "₹640"]);
  await expect(sheet).not.toContainText(/Market|screenshot|Sharma/);
  await button(page, "Pichhle 7 din").click();
  await expect(sheet.locator("dd")).toHaveText(["₹0", "+ ₹840", "− ₹200", "₹640"]);
  await button(page, "Theek hai").click();
  if (await button(page, "Vaapas").isVisible()) await button(page, "Vaapas").click();
  await expect(search).toHaveValue("Ramesh");
  await expect(page.locator(".k-row").last()).toContainText("₹680");
  expect(await saved(page)).toBe(raw);
  await page.goto("/#counter");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await context.setOffline(true);
  await page.reload();
  await expect(page).toHaveURL(/#counter$/);
  await select(page, "Ramesh Station");
  await expect(page.locator(".k-name")).toContainText("₹640");
  expect(await page.evaluate(() => localStorage.getItem("munshi:v1:ledger"))).toBeNull();
});

test("narrow Hindi view rejects different names, handles multiword Hindi and never contacts the configured agent", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 680 });
  await page.addInitScript(() =>
    localStorage.setItem("munshi:v1:settings", JSON.stringify({ backendUrl: "https://unused.invalid" })),
  );
  const calls: string[] = [];
  await page.route("https://unused.invalid/**", async (r) => {
    calls.push(r.request().url());
    await r.abort();
  });
  await page.goto("/#counter");
  await button(page, "हिन्दी").click();
  await page.getByLabel("नाम से खोजें").fill("गुप्ता");
  await select(page, "गुप्ता जी");
  await checkWidth(page);
  await button(page, "बोलें या लिखें").click();
  const sheet = page.getByRole("dialog");
  const submit = sheet.getByRole("button", { name: "एंट्री जाँचें" });
  await sheet.getByRole("textbox").fill("सुनीता ने दो सौ दिए");
  await submit.click();
  await expect(sheet.getByRole("alert")).toBeVisible();
  await sheet.getByRole("textbox").fill("गुप्ता जी ने ढाई सौ जमा किए");
  await submit.click();
  await expect(sheet).toContainText("पैसे मिले · ₹250");
  await expect(sheet).toContainText("₹70");
  await checkWidth(page);
  expect(await saved(page)).toBeNull();
  await button(page, "पक्का करें").click();
  await expect(page.locator(".k-name")).toContainText("₹70");
  expect(await saved(page)).not.toContain("ढाई");
  expect(calls).toHaveLength(0);
});

test("a full storage device keeps the draft, a newer tab blocks the stale confirmation", async ({
  page,
  context,
}) => {
  await page.goto("/#counter");
  await select(page, "Ramesh Station");
  await payment(page);
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException("full", "QuotaExceededError");
    };
  });
  await button(page, "Pakka karein").click();
  const error = page.getByRole("dialog").getByRole("alert");
  await expect(error).toContainText("Save nahi hua");
  await expect(page.getByRole("dialog")).toContainText("₹300");
  expect(await saved(page)).toBeNull();
  const other = await context.newPage();
  await other.goto("/#counter");
  await select(other, "Ramesh Station");
  await payment(other);
  await button(other, "Pakka karein").click();
  await expect(error).toContainText("Doosre tab");
  await other.close();
  await expect(button(page, "Pakka karein")).toBeDisabled();
  await page.reload();
  await select(page, "Ramesh Station");
  await expect(page.locator(".k-name")).toContainText("₹300");
  expect(JSON.parse((await saved(page))!).entries).toHaveLength(11);
});

test("explicit practice creation and reset preserve the original ledger", async ({ page }) => {
  await page.goto("/#counter");
  await page.evaluate(() => localStorage.setItem("munshi:v1:ledger", "unreadable classic data"));
  await page.getByLabel("Naam se khojein").fill("ramesh");
  await button(page, "Naya khata").click();
  await button(page, "Khata kholen").click();
  await expect(page.getByRole("alert")).toBeVisible();
  expect(await saved(page)).toBeNull();
  await page.getByLabel("Kalpanik naam aur pehchaan").fill("Ramesh Bazar");
  await button(page, "Khata kholen").click();
  await expect(page.locator(".k-name")).toContainText("Ramesh Bazar");
  await button(page, "Reset practice").click();
  await button(page, "B · ₹600").click();
  await button(page, "Haan, reset karein").click();
  await expect(page.locator(".k-row")).toHaveCount(8);
  await select(page, "Ramesh Station");
  await expect(page.locator(".k-name")).toContainText("₹600");
  expect(await saved(page)).not.toContain("Bazar");
  await page.goto("/");
  await expect(page.locator(".counter")).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("munshi:v1:ledger"))).toBe("unreadable classic data");
});

test("mock voice: denial, interim only, cancellation, late event and final Hindi transcript", async ({
  page,
}) => {
  await page.addInitScript(() => {
    let tries = 0;
    class MockMic {
      lang = "";
      onresult?: (e: unknown) => void;
      onerror?: (e: unknown) => void;
      onend?: () => void;
      start() {
        if (this.lang !== "hi-IN") throw Error("wrong language");
        tries++;
        if (tries === 1) {
          this.onerror?.({ error: "not-allowed" });
          return;
        }
        const words = (transcript: string, isFinal = true) => Object.assign([{ transcript }], { isFinal });
        if (tries === 2) this.onresult?.({ results: [words("गलत", false)] });
        if (tries === 3) {
          const late = this.onresult;
          window.addEventListener("late", () => late?.({ results: [words("गलत")] }), { once: true });
          return;
        }
        if (tries === 4) this.onresult?.({ results: [words("रमेश स्टेशन ने"), words("दो सौ जमा किए")] });
        this.onend?.();
      }
      abort() {}
    }
    Object.defineProperty(window, "SpeechRecognition", { value: MockMic });
  });
  await page.goto("/#counter");
  await select(page, "Ramesh Station");
  await button(page, "Bolein ya likhein").click();
  const sheet = page.getByRole("dialog");
  const check = sheet.getByRole("button", { name: "Entry jaanchein" });
  for (let i = 0; i < 2; i++) {
    await button(page, "Bolna shuru karein").click();
    await expect(sheet.getByRole("alert")).toBeVisible();
    await expect(check).toBeDisabled();
  }
  await button(page, "Bolna shuru karein").click();
  await button(page, "Sun rahe hain · Rokein").click();
  await page.evaluate(() => window.dispatchEvent(new Event("late")));
  await expect(sheet.getByRole("textbox")).toHaveValue("");
  await button(page, "Bolna shuru karein").click();
  await expect(sheet.getByRole("textbox")).toHaveValue("रमेश स्टेशन ने दो सौ जमा किए");
  await check.click();
  await expect(sheet).toContainText("Paise mile · ₹200");
  await expect(sheet).toContainText("₹300");
  expect(await saved(page)).toBeNull();
  await page.keyboard.press("Escape");
  await expect(page.getByLabel("Rakam", { exact: true })).toHaveValue("200");
});

test("unsupported microphone, scrolling and focus survive a round trip", async ({ page }) => {
  await page.addInitScript(() => {
    for (const key of ["SpeechRecognition", "webkitSpeechRecognition"])
      Object.defineProperty(window, key, { value: undefined });
  });
  await page.setViewportSize({ width: 365, height: 640 });
  await page.goto("/#counter");
  // Wait for the lazily loaded book and its fonts before measuring page scroll.
  await expect(page.locator(".k-row").last()).toContainText("Vikram");
  const position = await page.evaluate(async () => {
    await document.fonts.ready;
    window.scrollTo(0, document.documentElement.scrollHeight);
    return window.scrollY;
  });
  expect(position).toBeGreaterThan(0);
  await select(page, "Vikram");
  await button(page, "Bolein ya likhein").click();
  await expect(page.getByRole("dialog")).toContainText("Mic uplabdh nahi");
  await button(page, "Keypad par lautein").click();
  await payment(page);
  await button(page, "Pakka karein").click();
  await button(page, "Vaapas").click();
  await expect(page.locator(".k-row").last()).toBeFocused();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(position);
  await expect(page.locator(".k-row").last()).toContainText("₹20");
});

test("genuine repeat, rapid re-click and invalid precision", async ({ page }) => {
  await page.goto("/#counter");
  await select(page, "Ramesh Station");
  await button(page, "Paise mile").click();
  const field = page.getByLabel("Rakam", { exact: true });
  await field.fill("200.499");
  await expect(button(page, "Entry jaanchein")).toBeDisabled();
  await field.fill("२००");
  await button(page, "Entry jaanchein").click();
  await button(page, "Pakka karein").evaluate((node) => {
    (node as HTMLElement).click();
    (node as HTMLElement).click();
  });
  await expect(page.locator(".k-name")).toContainText("₹300");
  await payment(page);
  await expect(button(page, "Pakka karein")).toBeDisabled();
  await page.getByRole("checkbox").check();
  await button(page, "Pakka karein").click();
  await expect(page.locator(".k-name")).toContainText("₹100");
  const transactions = JSON.parse((await saved(page))!).entries;
  expect(transactions).toHaveLength(12);
  expect(transactions.at(-1).id).not.toBe(transactions.at(-2).id);
});
