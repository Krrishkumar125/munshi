import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

const shop = "/dukaan.html";
const pilot = "http://127.0.0.1:4174/";
const btn = (p: Page, name: string) => p.getByRole("button", { name, exact: true });
const modal = (p: Page) => p.getByRole("dialog");
const check = (p: Page) => btn(p, "Entry jaanchein").click();
const close = (p: Page) => btn(p, "Band karein").click();
const quick = (p: Page) => btn(p, "Bolein ya likhein").click();
const desk = async (p: Page) => {
  const back = btn(p, "Vaapas");
  if (await back.isVisible()) await back.click();
};
const now = new Date("2026-10-01T03:00Z");

test("public route, same-name choice, offline receipts and isolated demo reset", async ({
  page,
  context,
}) => {
  const external: string[] = [];
  context.on("request", (req) => {
    if (/^https?:/.test(req.url()) && new URL(req.url()).origin !== "http://127.0.0.1:4173")
      external.push(req.url());
  });
  await page.goto("/#counter");
  await page.locator(".k-shop-demo").click();
  await expect(page).toHaveURL(/dukaan\.html$/);
  await expect(page.locator(".total")).toContainText("₹3,880");
  await expect(page.locator("footer")).toContainText("Offline bhi chalega");
  const manifest = await (await page.request.get("/munshi.webmanifest")).json();
  expect(manifest.start_url).toBe("./dukaan.html");
  expect(manifest.shortcuts[0].url).toBe("./dukaan.html#collections");
  for (const icon of manifest.icons) {
    const response = await page.request.get(icon.src);
    expect(response.headers()["content-type"]).toContain("image/");
  }
  await page.evaluate(() => {
    localStorage.setItem("munshi:v1:ledger", "do not touch");
    localStorage.setItem("munshi:practice:v1", "original");
  });
  await quick(page);
  await btn(page, "Ramesh ko 340 udhaar").click();
  await check(page);
  await expect(page.locator(".matches button")).toHaveCount(2);
  await expect(btn(page, "Pakka karein")).toHaveCount(0);
  await page.locator(".matches button").filter({ hasText: "Station" }).click();
  await expect(modal(page)).toContainText("₹980");
  await expect(modal(page)).not.toContainText("Market");
  await btn(page, "Pakka karein").click();
  await expect(page.locator(".bill h1")).toHaveText("₹980");
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator(".row").filter({ hasText: "Station" })).toContainText("₹980");
  await expect(page.locator(".row").filter({ hasText: "Market" })).toContainText("₹680");
  await quick(page);
  await btn(page, "Sunita ne do sau rupaye diye").click();
  await check(page);
  await expect(btn(page, "Pakka karein")).toBeDisabled();
  await modal(page).getByRole("checkbox").check();
  await btn(page, "Pakka karein").click();
  await expect(page.locator(".bill h1")).toHaveText("₹1,050");
  await desk(page);
  await page.locator(".weekly-entry").click();
  await btn(page, "Demo shuru karein").click();
  await expect(page.locator(".c-summary strong")).toHaveText("₹2,350");
  await page.goto(shop);
  await btn(page, "Demo menu").click();
  await expect(page.locator("input[type=file]")).toHaveCount(0);
  await btn(page, "Phir se shuru karein").click();
  await expect(modal(page).getByRole("alert")).toContainText("Doosri bahi");
  await btn(page, "Demo reset karein").click();
  await expect(page.locator(".total")).toContainText("₹3,880");
  await expect(page.locator(".row").filter({ hasText: "Station" })).toContainText("₹640");
  expect(
    await page.evaluate(async () => [
      localStorage.getItem("munshi:v1:ledger"),
      localStorage.getItem("munshi:practice:v1"),
      (await indexedDB.databases()).map((d) => d.name),
    ]),
  ).toEqual(["do not touch", "original", ["munshi-shop-practice"]]);
  await page.goto(shop + "#collections");
  await expect(btn(page, "Demo shuru karein")).toBeVisible();
  expect(external).toEqual([]);
});

test("questions never write, screenshots are held, Devanagari payment needs verification and repeats need two checks", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 680 });
  await page.goto(shop);
  await quick(page);
  await btn(page, "Priya ka kitna baaki hai?").click();
  await check(page);
  await expect(page.locator(".matches")).toContainText("Advance");
  await expect(page.locator(".matches")).toContainText("₹180");
  await expect(btn(page, "Pakka karein")).toHaveCount(0);
  const input = page.locator(".spoken");
  await input.fill("Ramesh 500 ka UPI screenshot bheja");
  await check(page);
  await expect(modal(page).getByRole("alert")).toContainText("pushti nahi");
  await expect(btn(page, "Pakka karein")).toHaveCount(0);
  await input.fill("Sunita ne 300 diye " + "x".repeat(241));
  await expect(btn(page, "Entry jaanchein")).toBeDisabled();
  await close(page);
  await btn(page, "हिन्दी").click();
  for (const again of [false, true]) {
    await btn(page, "बोलें या लिखें").click();
    await input.fill("रमेश स्टेशन ने ढाई सौ रुपये दिए");
    await btn(page, "एंट्री जाँचें").click();
    await expect(modal(page)).toContainText("स्टेशन");
    await expect(modal(page)).toContainText(again ? "₹140" : "₹390");
    const boxes = modal(page).getByRole("checkbox");
    await expect(boxes).toHaveCount(again ? 2 : 1);
    await boxes.first().check();
    if (again) {
      await expect(btn(page, "पक्का करें")).toBeDisabled();
      await btn(page, "बंद करें").click();
    } else {
      await btn(page, "पक्का करें").click();
      await expect(page.locator(".bill h1")).toHaveText("₹390");
      await btn(page, "वापस").click();
    }
  }
  await expect(page.locator(".bill h1")).toHaveText("₹390");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test("local pilot checks counted money, exports figures and itemises only one corrected statement", async ({
  page,
}) => {
  await page.clock.setFixedTime(now);
  await page.addInitScript(() => {
    window.print = () => {
      document.documentElement.dataset.print = "1";
    };
  });
  await page.goto(pilot);
  await expect(btn(page, "Bolein ya likhein")).toHaveCount(0);
  await btn(page, "Likh kar jodein").click();
  await expect(page.locator(".recorder")).toHaveCount(0);
  await page.locator(".spoken").fill("Sunita ne 250.50 rupaye diye");
  await check(page);
  await modal(page).getByRole("checkbox").check();
  await btn(page, "Pakka karein").click();
  await expect(page.locator(".bill h1")).toHaveText("₹999.50");
  await desk(page);
  await btn(page, "Report").click();
  await expect(page.locator(".daily-sums")).toContainText("₹250.50");
  const cash = page.getByLabel("Nakad ₹"),
    bank = page.getByLabel("UPI / bank ₹");
  const result = page.locator(".counted [role=status]");
  await cash.fill("१००");
  await expect(result).toHaveCount(0);
  await bank.fill("150.49");
  await expect(result).toContainText("₹0.01 kam mile");
  await bank.fill("150.51");
  await expect(result).toContainText("₹0.01 zyada mile");
  await bank.fill("150.500");
  await expect(page.locator(".counted [role=alert]")).toBeVisible();
  await bank.fill("150.5");
  await expect(result).toContainText("Mil gaya");
  await btn(page, "Kal").click();
  await expect(cash).toHaveValue("");
  await expect(bank).toHaveValue("");
  await expect(page.locator(".daily-sums")).toContainText("₹200");
  await btn(page, "7 din").click();
  await expect(page.locator(".daily-sums")).toContainText("₹450.50");
  await btn(page, "Sab dekhein").click();
  await expect(page.locator(".report-row")).toHaveCount(8);
  const ready = page.waitForEvent("download");
  await btn(page, "Sabhi khaate · CSV").click();
  const download = await ready;
  expect(download.suggestedFilename()).toBe("munshi-2026-09-25-2026-10-01.csv");
  const body = await readFile(await download.path(), "utf8");
  expect(body).not.toMatch(/Sunita|Station|Ramesh|Sharma|Market/);
  expect(body).toContain("2026-09-25,2026-10-01,2,1250.00,0.00,0.00,250.50,999.50,0.00,1");
  await page.locator(".report-row").filter({ hasText: "Station" }).click();
  await btn(page, "Sudhaarein Udhaar diya ₹340").click();
  await page.getByLabel("Rakam", { exact: true }).fill("310");
  await check(page);
  await btn(page, "Sudhaar pakka karein").click();
  await expect(page.locator(".bill h1")).toHaveText("₹610");
  await btn(page, "Parchi").click();
  await page.locator(".receipt-lines summary").click();
  await expect(page.locator(".receipt-lines tbody tr")).toHaveCount(2);
  await expect(page.locator(".receipt-lines")).toContainText("Sudhaara");
  await btn(page, "Print / PDF").click();
  const print = page.locator(".print-document");
  await expect(page.locator("html")).toHaveAttribute("data-print", "1");
  await expect(print).toBeHidden();
  await page.emulateMedia({ media: "print" });
  await expect(print).toBeVisible();
  await expect(page.locator("#root")).toBeHidden();
  await expect(print).toContainText("Ramesh");
  await expect(print).toContainText("₹610");
  await expect(print).not.toContainText(/Station|Market|Sharma|Sunita|₹340|₹250/);
  await page.emulateMedia({ media: "screen" });
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  await expect(print).toHaveCount(0);
  await close(page);
  await desk(page);
  await btn(page, "Report").click();
  await expect(modal(page)).toContainText("Is dauraan sudhaar");
  await expect(page.locator(".daily-sums")).not.toContainText("₹310");
  await btn(page, "30 din").click();
  await expect(page.locator(".daily-sums")).toContainText("₹310");
});

test("mock browser speech discards cancelled and partial results, with local Hindi read-back on demand", async ({
  page,
}) => {
  await page.addInitScript(() => {
    let attempts = 0;
    class Mic {
      lang = "";
      onresult?: (event: unknown) => void;
      onerror?: (event: unknown) => void;
      onend?: () => void;
      start() {
        if (this.lang !== "hi-IN") throw new Error("wrong language");
        attempts++;
        const phrase = (transcript: string, isFinal = true) => Object.assign([{ transcript }], { isFinal });
        if (attempts === 1) return this.onerror?.({ error: "not-allowed" });
        if (attempts === 2) this.onresult?.({ results: [phrase("सुनीता", false)] });
        if (attempts === 3) {
          const delayed = this.onresult;
          window.addEventListener("late", () => delayed?.({ results: [phrase("गलत")] }), { once: true });
          return;
        }
        if (attempts === 4)
          this.onresult?.({ results: [phrase("रमेश स्टेशन ने"), phrase("ढाई सौ रुपये दिए")] });
        this.onend?.();
      }
      abort() {}
    }
    Object.defineProperty(window, "SpeechRecognition", { value: Mic });
    Object.defineProperty(window, "SpeechSynthesisUtterance", {
      value: class {
        text: string;
        constructor(text: string) {
          this.text = text;
        }
      },
    });
    const remote = { localService: false, voiceURI: "cloud", lang: "hi-IN" };
    const local = { localService: true, voiceURI: "device", lang: "hi-IN" };
    const synth = Object.assign(new EventTarget(), {
      getVoices: () => [remote, local],
      speak: (line: SpeechSynthesisUtterance) => {
        document.documentElement.dataset.voice = line.voice?.voiceURI;
        document.documentElement.dataset.spoken = line.text;
      },
      cancel: () => {
        document.documentElement.dataset.stopped = "yes";
      },
    });
    Object.defineProperty(window, "speechSynthesis", { value: synth });
  });
  await page.goto(shop);
  await quick(page);
  const input = page.locator(".spoken");
  const mic = btn(page, "Bolna shuru karein");
  await input.fill("Sunita ko 300 udhaar");
  await mic.click();
  await expect(modal(page)).toContainText("anumati");
  await expect(input).toHaveValue("");
  await mic.click();
  await expect(btn(page, "Entry jaanchein")).toBeDisabled();
  await mic.click();
  await btn(page, "Radd karein").click();
  await page.evaluate(() => window.dispatchEvent(new Event("late")));
  await expect(input).toHaveValue("");
  await mic.click();
  await expect(input).toHaveValue("रमेश स्टेशन ने ढाई सौ रुपये दिए");
  await check(page);
  await expect(btn(page, "Pakka karein")).toBeDisabled();
  await expect(page.locator("html")).not.toHaveAttribute("data-spoken", /.+/);
  await btn(page, "Hindi mein sunein").click();
  await expect(page.locator("html")).toHaveAttribute("data-voice", "device");
  await expect(page.locator("html")).toHaveAttribute("data-spoken", /रमेश.*250 रुपये.*390 रुपये/);
  await expect(page.locator("html")).not.toHaveAttribute("data-spoken", /स्टेशन|Station/);
  await close(page);
  await expect(page.locator("html")).toHaveAttribute("data-stopped", "yes");
  await expect(page.locator(".bill h1")).toHaveText("₹640");
  await btn(page, "Parchi").click();
  await btn(page, "Hindi mein sunein").click();
  await expect(page.locator("html")).toHaveAttribute(
    "data-spoken",
    /रमेश.*नया उधार.*340 रुपये.*पैसे मिले.*200 रुपये.*640 रुपये/,
  );
  await close(page);
  await desk(page);
  await btn(page, "Report").click();
  for (const range of ["Kal", "30 din", "Aaj", "7 din"]) {
    await btn(page, range).click();
    await expect(modal(page).locator(".speak")).toHaveCount(1);
    await expect(modal(page).locator(".counted")).toHaveCount(1);
  }
  await btn(page, "Hindi mein sunein").click();
  await expect(page.locator("html")).toHaveAttribute(
    "data-spoken",
    /नया उधार 340 रुपये.*पैसे मिले 200 रुपये.*बकाया 3880 रुपये.*180 रुपये/,
  );
});

test("read-back stays hidden when a remote Hindi service is the only voice", async ({ page }) => {
  await page.addInitScript(() => {
    const synth = Object.assign(new EventTarget(), {
      getVoices: () => [
        { voiceURI: "network", localService: false, lang: "hi-IN" },
        { voiceURI: "english", localService: true, lang: "en-IN" },
      ],
      speak: () => {
        throw Error("must not speak");
      },
    });
    Object.defineProperty(window, "speechSynthesis", { value: synth });
    Object.defineProperty(window, "SpeechSynthesisUtterance", { value: class {} });
    Object.defineProperty(window, "SpeechRecognition", { value: undefined });
    Object.defineProperty(window, "webkitSpeechRecognition", { value: undefined });
  });
  await page.goto(shop);
  await quick(page);
  await expect(modal(page)).toContainText("mic nahi chalta");
  await btn(page, "Sunita ne do sau rupaye diye").click();
  await check(page);
  await expect(btn(page, "Pakka karein")).toBeDisabled();
  await expect(modal(page).locator(".speak")).toHaveCount(0);
  await close(page);
  await btn(page, "Parchi").click();
  await expect(btn(page, "Print / PDF")).toBeVisible();
  await expect(modal(page).locator(".speak")).toHaveCount(0);
});

test("a newer tab prevents a stale report export even if broadcasts are unavailable", async ({
  page,
  context,
}) => {
  await context.addInitScript(() => Object.defineProperty(window, "BroadcastChannel", { value: undefined }));
  await page.goto(shop);
  await btn(page, "Report").click();
  let exported = false;
  page.on("download", () => {
    exported = true;
  });
  const other = await context.newPage();
  await other.goto(shop);
  await quick(other);
  await other.locator(".spoken").fill("Sunita ko 40 udhaar");
  await check(other);
  await btn(other, "Pakka karein").click();
  await expect(other.locator(".bill h1")).toHaveText("₹1,290");
  await btn(page, "Sabhi khaate · CSV").click();
  await expect(page.getByText(/Bahi badal gayi/)).toBeVisible();
  expect(exported).toBe(false);
});

test("practice and shop controls fit portrait tablet widths", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 900 });
  await page.goto("/#counter");
  await expect(page.locator(".k-pad")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(768);
  await btn(page, "हिन्दी").click();
  await page.locator(".k-shop-demo").click();
  await expect(btn(page, "हिन्दी")).toHaveAttribute("aria-pressed", "true");
  await btn(page, "रिपोर्ट").click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(768);
  expect(await modal(page).evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
});
