import { test, expect, type Page } from "@playwright/test";

const button = (p: Page, name: string) => p.getByRole("button", { name, exact: true });
const search = (p: Page) => p.getByLabel("Graahak khojein");
const filter = (p: Page, label: string) => p.locator(".balance-tabs button").filter({ hasText: label });
const entry = (p: Page) => button(p, "Bolein ya likhein").click();

test("new devices open Dukaan with local artwork and both scripts available offline", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/dukaan\.html$/);
  await expect(page.locator(".total")).toContainText("₹3,880");
  await expect(page.locator(".advance")).toContainText("₹180");
  await expect(page.locator("footer")).toContainText("Offline bhi chalega");
  await context.setOffline(true);
  await page.goto("/");
  await button(page, "हिन्दी").click();
  await expect(page.locator(".quick-entry")).toContainText("बोलें या लिखें");
  const assets = await page.evaluate(async () => {
    await document.fonts.ready;
    const image = new Image();
    image.src = getComputedStyle(document.querySelector(".hero")!, "::after").backgroundImage.slice(5, -2);
    await image.decode();
    return [
      image.naturalWidth > 0,
      document.fonts.check('600 16px "DM Sans"', "Munshi"),
      document.fonts.check('600 16px "Noto Sans Devanagari"', "खाता"),
    ];
  });
  expect(assets).toEqual([true, true, true]);
  await button(page, "डेमो मेन्यू").click();
  await page.getByRole("link", { name: "अभ्यास खाता" }).click();
  await expect(page.locator(".k-hero")).toContainText("₹4,630");
  await page.goto("/#classic");
  await expect(page.locator(".app")).toBeVisible();
});

test("filter, search, review full settlement, then ask the shop a read-only question", async ({ page }) => {
  await page.goto("/dukaan.html");
  await filter(page, "Advance").click();
  await expect(page.locator(".row")).toHaveCount(1);
  await expect(page.locator(".row")).toContainText("Priya");
  await search(page).fill("Station रमेश");
  await expect(page.locator(".row")).toHaveCount(0);
  await filter(page, "Baaki").click();
  await expect(page.locator(".row")).toHaveCount(1);
  await page.locator(".row").click();
  await button(page, "Paise mile").click();
  await button(page, "Poora baaki ₹640").click();
  await expect(page.locator(".live-balance")).toContainText("Hisaab saaf");
  await button(page, "Entry jaanchein").click();
  await expect(button(page, "Pakka karein")).toBeDisabled();
  await expect(page.locator(".bill h1")).toHaveText("₹640");
  await page.getByRole("dialog").getByRole("checkbox").check();
  await button(page, "Pakka karein").click();
  await expect(page.locator(".bill h1")).toHaveText("₹0");
  if (await button(page, "Vaapas").isVisible()) await button(page, "Vaapas").click();
  await expect(filter(page, "Sabhi")).toHaveAttribute("aria-pressed", "true");
  await expect(search(page)).toHaveValue("Station रमेश");
  await expect(page.locator(".total")).toContainText("₹3,240");
  await entry(page);
  await button(page, "Aaj kitne paise mile?").click();
  await button(page, "Entry jaanchein").click();
  await expect(page.locator(".answer-card")).toContainText("₹640");
  await expect(button(page, "Pakka karein")).toHaveCount(0);
  await page.locator(".spoken").fill("कुल बकाया कितना है?");
  await expect(page.locator(".answer-card")).toHaveCount(0);
  await button(page, "Entry jaanchein").click();
  await expect(page.locator(".answer-card")).toContainText("₹3,240");
  await button(page, "Band karein").click();
  await page.reload();
  await expect(page.locator(".total")).toContainText("₹3,240");
  await expect(filter(page, "Saaf")).toContainText("3");
});

test("phone Back returns to the same filtered person and never stores a customer in the URL", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto("/dukaan.html");
  await search(page).fill("Ramesh");
  await page.locator(".row").last().click();
  await expect(page.locator(".bill h1")).toHaveText("₹680");
  await expect(page).toHaveURL(/dukaan\.html#account$/);
  expect(await page.evaluate(() => history.state)).toBeNull();
  await page.goBack();
  await expect(search(page)).toHaveValue("Ramesh");
  await expect(page.locator(".row").last()).toBeFocused();
  await expect(page.locator(".row")).toHaveCount(2);
  await page.goForward();
  await expect(search(page)).toBeVisible();
  await expect(page.locator(".detail")).toBeHidden();
});

test("a withdrawn final speech result can't leave a payment in the textbox", async ({ page }) => {
  await page.addInitScript(() => {
    class Recognition {
      onresult?: (e: unknown) => void;
      onend?: () => void;
      start() {
        this.onresult?.({
          results: [Object.assign([{ transcript: "Sunita ne 100 diye" }], { isFinal: true })],
        });
        this.onresult?.({ results: [] });
        this.onend?.();
      }
      abort() {}
    }
    Object.defineProperty(window, "SpeechRecognition", { value: Recognition });
  });
  await page.goto("/dukaan.html");
  await entry(page);
  await button(page, "Bolna shuru karein").click();
  await expect(page.locator(".spoken")).toHaveValue("");
  await expect(button(page, "Entry jaanchein")).toBeDisabled();
  await expect(page.getByRole("alert")).toContainText("Saaf nahi suna");
});
