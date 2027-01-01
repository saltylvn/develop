import { describe, expect, it } from "vitest";
import { planAddition } from "./addToPlan";
import type { DayKind } from "./defaults";

const day = (kind: DayKind, title = "Legs") => ({ id: "d", weekday: 1, kind, title });
const ex = (name: string) => ({ name, sets: 3, rep_min: 8, rep_max: 10 });

describe("planAddition", () => {
  it("adds below what's there and skips what's already on the day", () => {
    expect(planAddition(day("lift"), [{ name: "squat" }], [ex("Squat"), ex("Lunge")])).toEqual({ add: [ex("Lunge")], already: ["Squat"], becomes: null });
  });
  it("turns a rest day into a lifting day, and keeps a cardio day's cardio", () => {
    expect(planAddition(day("rest", "Recovery Day"), [], [ex("Lunge")])).toMatchObject({ becomes: { kind: "lift", title: "Lifting" } });
    expect(planAddition(day("cardio", "Push"), [], [ex("Lunge")])).toMatchObject({ becomes: { kind: "both", title: "Push" } });
  });
  it("stops at the most a day can hold", () => {
    const full = Array.from({ length: 30 }, (_, i) => ({ name: `E${i}` }));
    expect(planAddition(day("lift"), full, [ex("Lunge")])).toHaveProperty("problem");
  });
});
