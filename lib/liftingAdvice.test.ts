import { describe, expect, it } from "vitest";
import { allowedLink } from "./coach";
import { basisText, demoAdvice, isAdviceAction, isAdviceState, parseLiftingAdvice } from "./liftingAdvice";

const source = { title: "Guide", source: "Legion", url: "https://legionathletics.com/x/" };
const from = { name: "Row", sets: 3, rep_min: 8, rep_max: 10 };
const adjust = {
  type: "adjustment", exercise_id: "e", weekday: 3, basis: "log", tip: null, from, to: { ...from, sets: 4 },
  log_reason: "Same weight for 3 weeks.", article_reason: "More sets help.", source,
};
const tip = { ...adjust, type: "improvement", from: null, to: null, basis: null, tip: "Slow down", log_reason: "", weekday: null };
const row = (items: unknown[], states: unknown = items.map(() => "open")) => ({
  for_date: "2026-12-27", note: { headline: "h", plan_summary: "p", items }, states,
});

describe("parseLiftingAdvice", () => {
  it("reads suggestions with where each one stands", () => {
    const advice = parseLiftingAdvice(row([adjust, tip], ["applied", "open"]));
    expect(advice?.items.map((i) => [i.index, i.item.type, i.state])).toEqual([[0, "adjustment", "applied"], [1, "improvement", "open"]]);
    expect(advice?.items[0].item).toMatchObject({ weekday: 3, logReason: "Same weight for 3 weeks.", to: { sets: 4 } });
  });

  it("is fine with no suggestions, and none at all for a malformed note", () => {
    expect(parseLiftingAdvice(row([]))?.items).toEqual([]);
    for (const bad of [null, [], "x", {}, { ...row([]), for_date: "soon" }, { ...row([]), note: { headline: "h" } }])
      expect(parseLiftingAdvice(bad)).toBeNull();
  });

  it("leaves out bad suggestions but keeps the others' places, so a tap reaches the right one", () => {
    const advice = parseLiftingAdvice(row([{ ...adjust, source: { ...source, url: "https://evil.example.com/" } }, tip]));
    expect(advice?.items.map((i) => i.index)).toEqual([1]);
  });

  it.each([
    ["no article", { ...adjust, source: null }],
    ["no reason from the article", { ...adjust, article_reason: "" }],
    ["no new target", { ...adjust, to: null }],
    ["a set count that isn't whole", { ...adjust, to: { ...from, sets: 2.5 } }],
    ["an unknown basis", { ...adjust, basis: "vibes" }],
    ["an unknown type", { ...adjust, type: "delete" }],
    ["a tip with no words", { ...tip, tip: " " }],
  ])("leaves out a suggestion with %s", (_label, item) => {
    expect(parseLiftingAdvice(row([item]))?.items).toEqual([]);
  });

  it("leaves out suggestions whose standing is unknown, and any past the third", () => {
    expect(parseLiftingAdvice(row([adjust], ["huh"]))?.items).toEqual([]);
    expect(parseLiftingAdvice(row([adjust], null))?.items).toEqual([]);
    expect(parseLiftingAdvice(row([tip, tip, tip, tip]))?.items).toHaveLength(3);
  });
});

describe("the small helpers", () => {
  it("knows its actions and states", () => {
    expect(isAdviceAction("apply") && isAdviceState("stale")).toBe(true);
    expect(isAdviceAction("delete") || isAdviceAction(null) || isAdviceState(undefined)).toBe(false);
  });

  it("says where the numbers come from", () => {
    expect(basisText("log")).toBe("numbers from your log");
    expect(basisText("article")).toBe("numbers from the article");
    expect(basisText("muscles")).toBe("works the same muscles");
  });

  it("gives the demo a dated sample with allowed links", () => {
    const demo = demoAdvice("2026-12-28");
    expect(demo.forDate).toBe("2026-12-27");
    expect(demo.items.length).toBeGreaterThan(0);
    expect(demo.items.every((i) => allowedLink(i.item.source.url))).toBe(true);
  });
});
