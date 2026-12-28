import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { practiceBook, readNote } from "../frontend/src/counter/model";
import { capture } from "../src/pilot/capture";
import { collectionSample } from "../src/pilot/collections";

// A dry run of the prewritten targets. Browser recognition and speakers are outside this test.
const rows = readFileSync(new URL("../docs/voice-trial.csv", import.meta.url), "utf8")
  .trim()
  .split(/\r?\n/)
  .slice(1)
  .map((line) => {
    // The first eight columns of the blank protocol contain no commas or quoted values.
    const [speaker, device, condition, order, account, phrase, expected, rupees] = line.split(",");
    return { speaker, device, condition, order, account, phrase, expected, rupees };
  });
it("keeps 12 blocks of four entries and one hold", () => {
  expect(rows).toHaveLength(60);
  const blocks = new Set(rows.map((r) => [r.speaker, r.device, r.condition].join("/")));
  expect(blocks.size).toBe(12);
  for (const key of blocks) {
    const block = rows.filter((r) => [r.speaker, r.device, r.condition].join("/") === key);
    expect(block.map((r) => r.order)).toEqual(["1", "2", "3", "4", "5"]);
    expect(block.map((r) => r.expected).sort()).toEqual(["hold", "payment", "payment", "udhaar", "udhaar"]);
  }
});
it.each(rows)("text only · $phrase", async ({ account, phrase, expected, rupees }) => {
  const book = practiceBook();
  const id = book.customers.find((c) => c.name === account)?.id;
  if (!id) throw new Error("Missing practice account");
  const result = await readNote(book, id, phrase, null);
  if (expected === "hold") expect(result).toHaveProperty("error");
  else expect(result).toEqual({ direction: expected, input: rupees });
});

// Dukaan starts with no selected customer. Verify the person as well as the
// amount against the same 60 unmodified prompts used by the practice counter.
const demo = collectionSample();
it.each(rows)("Dukaan text only · $phrase", async ({ account, phrase, expected, rupees }) => {
  const target = demo.accounts.find(a => (a.name + " " + a.label).trim() === account);
  if (!target) throw new Error("Missing Dukaan account");
  const draft = await capture(demo, phrase);
  if (expected === "hold") expect(draft).toHaveProperty("error");
  else expect(draft).toEqual({ ids: [target.id], kind: expected, value: rupees });
});
