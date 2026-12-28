import { describe, expect, it } from "vitest";
import { numbersIn } from "../src/core/index.js";

const money = (s: string) => numbersIn(s).filter((n) => n.role !== "quantity").map((n) => n.value);

describe("Hinglish number parser", () => {
  it.each([
    ["sau rupaye", 100],
    ["dedh sau", 150],
    ["dhai sau", 250],
    ["adhai sau", 250],
    ["अढ़ाई सौ", 250],
    ["अढाई हज़ार", 2500],
    ["डेड़ सौ", 150],
    ["देढ़ हजार", 1500],
    ["do sau", 200],
    ["paanch sau pachas", 550],
    ["ek hazaar", 1000],
    ["dedh hazaar", 1500],
    ["sadhe teen sau", 350],
    ["sava sau", 125],
    ["paune do sau", 175],
    ["2 hazaar 500", 2500],
    ["1.5k", 1500],
    ["Rs. 1,200", 1200],
    ["\u20B9 1,20,000", 120000],
    ["\u0921\u0947\u0922\u093C \u0938\u094C", 150],
    ["\u0922\u093E\u0908 \u0938\u094C", 250],
    ["\u0969\u0966\u0966 \u0930\u0941\u092A\u092F\u0947", 300],
    ["\u092A\u093E\u0901\u091A \u0938\u094C", 500],
    ["fifty rupees", 50],
  ])("%s -> %d", (text, value) => {
    expect(money(text)).toEqual([value]);
  });

  it("treats a number before a unit as quantity, not money", () => {
    const nums = numbersIn("2 kilo chawal 120 rupaye");
    expect(nums.map((n) => [n.value, n.role])).toEqual([[2, "quantity"], [120, "money"]]);
  });

  it("does not read the verb 'do' or 'ke saath' as numbers", () => {
    expect(money("likh do")).toEqual([]);
    expect(money("Ramesh ke saath gaya")).toEqual([]);
  });

  it("reports exact character spans for highlighting", () => {
    const s = "Ramesh ne dedh sau liya";
    const [n] = numbersIn(s);
    expect(s.slice(n.span[0], n.span[1])).toBe("dedh sau");
  });

  it("detects a per-unit rate", () => {
    const n = numbersIn("2 kilo chawal 60 rupaye kilo").find((x) => x.role === "money");
    expect(n?.perUnit).toBe("kilo");
  });
});
