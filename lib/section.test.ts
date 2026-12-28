import { describe, expect, it } from "vitest";
import { sectionFor } from "./section";

describe("sectionFor", () => {
  it.each([
    ["/plan", "plan"],
    ["/workouts", "fitness"],
    ["/workouts/plan", "fitness"], // Edit plan is part of Fitness, not the Plan tab
    ["/workouts/plan/abc", "fitness"],
    ["/weight", "weight"],
    ["/food", "weight"], // Nutrition opens from Weight
    ["/food/saved/abc", "weight"],
    ["/settings", null],
    ["/login", null],
    ["/", null],
    ["/planner", null], // only whole path parts count
  ])("%s -> %s", (path, section) => {
    expect(sectionFor(path)).toBe(section);
  });
});
