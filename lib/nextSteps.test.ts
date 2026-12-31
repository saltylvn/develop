import { describe, expect, it } from "vitest";
import { addDays, isoWeekday } from "./dates";
import { nextSteps, nextWeight, type NextStepsInput } from "./nextSteps";
import { loadNextSteps } from "./nextStepsQuery";
import { fakeSupabase } from "./testing/fakeSupabase";

const TODAY = "2026-12-31"; // a Thursday
const ago = (n: number) => addDays(TODAY, -n);
const range = (from: number, to: number) => Array.from({ length: from - to + 1 }, (_, i) => ago(from - i));

const day = (weekday: number, kind: "lift" | "cardio" | "rest", title: string, cardio?: string) => ({
  id: `d${weekday}`, weekday, kind, title, cardio_plan_kind: cardio ?? null,
});
const bench = { id: "bench", weekday: 1, name: "Bench", target_sets: 3, rep_min: 6, rep_max: 8 };
const bout = (date: string, weight: number, reps: number[], id = "bench") =>
  reps.map((r) => ({ date, exercise_id: id, name: id, weight, reps: r }));
const mondays = [24, 17, 10, 3].map(ago);

/** Mon / Wed / Fri lifting, all done, everything on track. Each test changes one thing. */
function input(change: Partial<NextStepsInput> = {}, goals: Partial<NextStepsInput["goals"]> = {}): NextStepsInput {
  const liftDates = range(28, 1).filter((d) => [1, 3, 5].includes(isoWeekday(d)));
  return {
    today: TODAY,
    days: [day(1, "lift", "Chest"), day(2, "cardio", "Cardio", "run"), day(3, "lift", "Legs"), day(5, "lift", "Arms")],
    exercises: [bench],
    sets: liftDates.flatMap((d) => bout(d, 100 + (28 - (Date.parse(TODAY) - Date.parse(d)) / 86_400_000), [7, 7, 6])),
    cardio: range(35, 1).filter((d) => isoWeekday(d) === 2).map((date) => ({ date, kind: "run", distance: 5, distance_unit: "mi" })),
    weighIns: range(28, 0).filter((_, i) => i % 4 === 0).map((date, i) => ({ date, pounds: 200 - i * 0.57 })), // about -1 lb a week
    food: range(14, 1).map((date) => ({ date, calories: 2000, protein: 160 })),
    goals: {
      calories: 2000, protein: 160, targetWeight: 180, pace: 1,
      cardio: { run: 5, cycle: null, swim: null, walk: null }, priorityLifts: [], ...goals,
    },
    ...change,
  };
}
const run = (change?: Partial<NextStepsInput>, goals?: Partial<NextStepsInput["goals"]>) => nextSteps(input(change, goals));
const status = (result: ReturnType<typeof run>, label: string) => result.checks.find((c) => c.label === label)?.status;
const step = (result: ReturnType<typeof run>, id: string) => result.steps.find((s) => s.id === id);

describe("nextSteps", () => {
  it("says nothing needs changing when everything is on track", () => {
    const result = run();
    expect(result.steps).toEqual([]);
    expect(result.checks.map((c) => c.status)).toEqual(["ok", "ok", "ok", "ok", "ok"]);
  });

  it("recommends nothing for a new account, instead of calling it behind", () => {
    const result = run({ sets: [], cardio: [], weighIns: [], food: [] }, { targetWeight: null });
    expect(result.steps).toEqual([]);
    expect(result.checks.every((c) => c.status === "unknown")).toBe(true);
  });

  it("shows at most three steps, showing up first, and lists the rest under the checks", () => {
    const result = run(
      { sets: bout(ago(20), 100, [8, 8, 8]), cardio: [], food: range(14, 1).map((date) => ({ date, calories: 2400, protein: 80 })), weighIns: range(28, 0).map((date) => ({ date, pounds: 200 })) },
    );
    expect(result.steps.map((s) => s.id)).toEqual(["next-lift-day", "calories", "protein"]);
    expect(status(result, "Cardio")).toBe("act");
  });
});

describe("lifting days", () => {
  it("names the next lifting day after two weeks without lifting", () => {
    const s = step(run({ sets: bout(ago(20), 100, [7, 7, 6]) }), "next-lift-day")!;
    expect(s.action).toBe("Lift on Friday: Arms");
    expect(s.because).toBe("No lifting logged in the last 20 days.");
    expect(s.link?.href).toBe("/workouts?date=2027-01-01");
  });

  it("suggests a smaller plan when you keep doing part of a bigger one", () => {
    const result = run({ sets: mondays.flatMap((d, i) => bout(d, 100 + i * 5, [7, 7, 6])) });
    const s = step(result, "fewer-lift-days")!;
    expect(s.action).toBe("Plan 2 lifting days a week instead of 3");
    expect(s.facts[0]).toEqual({ label: "Workouts logged", value: "4 in the last 28 days" });
    expect(s.facts[1].value).toBe("12 (using today's plan)");
  });

  it("doesn't count weeks before you started logging", () => {
    const from = ago(9); // a Tuesday
    const recent = <T extends { date: string }>(rows: T[]) => rows.filter((r) => r.date >= from);
    const all = input();
    const result = run({ sets: recent(all.sets), cardio: recent(all.cardio), weighIns: recent(all.weighIns), food: recent(all.food) });
    expect(status(result, "Lifting days")).toBe("ok");
  });
});

describe("lifts", () => {
  const upTo = (last: number[][]) => mondays.flatMap((d, i) => bout(d, 100, last[i] ?? [7, 7, 6]));
  const only = (sets: NextStepsInput["sets"]) => ({ sets, days: [day(1, "lift", "Chest")] });

  it("adds weight when every set hit the top of the range twice in a row", () => {
    const s = step(run(only(upTo([[7, 7, 6], [7, 7, 7], [8, 8, 8], [9, 8, 8]]))), "add-weight")!;
    expect(s.action).toBe("Bench: try 105 lb next time");
    expect(s.facts.map((f) => f.value)).toEqual(["100 lb × 8, 8, 8", "100 lb × 9, 8, 8", "8 reps"]);
  });

  it.each([
    ["one short set", [[6, 6, 6], [6, 6, 7], [8, 8, 8], [8, 8, 7]]],
    ["a missing set", [[6, 6, 6], [6, 6, 7], [8, 8, 8], [8, 8]]],
  ])("doesn't with %s", (_name, reps) => {
    expect(step(run(only(upTo(reps))), "add-weight")).toBeUndefined();
  });

  it("puts priority lifts first and names the others", () => {
    const row = { ...bench, id: "row", name: "Row" };
    const maxed = mondays.flatMap((d) => [...bout(d, 100, [8, 8, 8]), ...bout(d, 45, [8, 8, 8], "row")]);
    const s = step(run({ ...only(maxed), exercises: [bench, row] }, { priorityLifts: ["Row"] }), "add-weight")!;
    expect(s.action).toBe("Row: try 47.5 lb next time");
    expect(s.facts.at(-1)).toEqual({ label: "Also ready for more", value: "Bench" });
  });

  it("spots a stuck lift, but counts extra reps as progress", () => {
    expect(step(run(only(upTo([]))), "stuck-lift")?.action).toBe("Bench: same weight, one more rep per set");
    expect(step(run(only(upTo([]))), "stuck-lift")?.source).toBeNull();
    expect(step(run(only(upTo([[5, 5, 5], [6, 5, 5], [6, 6, 6], [7, 6, 6]]))), "stuck-lift")).toBeUndefined();
  });

  it("waits while you're away from lifting", () => {
    const sets = [27, 20].flatMap((n) => bout(ago(n), 100, [8, 8, 8]));
    expect(status(run({ sets }), "Lifts")).toBe("unknown");
  });

  it("steps weights up in sizes you can load", () => {
    expect([25, 100, 300].map(nextWeight)).toEqual([27.5, 105, 310]);
  });
});

describe("weight", () => {
  const flat = range(28, 0).map((date) => ({ date, pounds: 200 }));
  const food = (n: number, calories: number) => range(n, 1).map((date) => ({ date, calories, protein: 160 }));

  it("asks for food logs first when it can't tell why the scale isn't moving", () => {
    expect(step(run({ weighIns: flat, food: food(6, 2000) }), "log-food")?.facts.at(-1)?.value).toBe("6 of the last 14");
  });

  it("leaves half-logged days out", () => {
    expect(step(run({ weighIns: flat, food: food(14, 900) }), "log-food")?.facts.at(-1)?.value).toBe("0 of the last 14");
  });

  it("points to calories when you're over your goal", () => {
    expect(step(run({ weighIns: flat, food: food(14, 2300) }), "calories")?.action).toBe("Bring calories back to your 2,000 goal");
  });

  it("never says to eat less than your goal: at your goal, it asks you to review the goals", () => {
    expect(step(run({ weighIns: flat }), "check-goals")?.action).toBe("Review your calorie goal and weekly pace");
  });

  it("slows you down when you're losing too fast", () => {
    const weighIns = range(28, 0).map((date, i) => ({ date, pounds: 200 - i * 0.5 }));
    expect(step(run({ weighIns }), "losing-fast")?.because).toContain("−3.5 lb a week against a planned −1");
  });

  it("asks for a weigh-in when the last one is old, and needs four to judge a trend", () => {
    expect(step(run({ weighIns: [{ date: ago(12), pounds: 200 }] }), "weigh-in")?.because).toContain("12 days ago");
    expect(status(run({ weighIns: [{ date: ago(20), pounds: 200 }, { date: ago(1), pounds: 200 }] }), "Weight")).toBe("unknown");
  });
});

describe("protein", () => {
  const eats = (grams: number) => ({ food: range(14, 1).map((date) => ({ date, calories: 2000, protein: grams })) });

  it("aims for the goal or 1.6 g per kg, whichever is closer", () => {
    expect(step(run(eats(100)), "protein")?.action).toBe("Eat about 45 g more protein a day"); // 196 lb: 142 g
  });

  it("doesn't nag when you're under your goal but past the research level", () => {
    const result = run(eats(150), { protein: 200 });
    expect(status(result, "Protein")).toBe("ok");
  });
});

describe("cardio", () => {
  it("aims halfway from your average to your goal", () => {
    const s = step(run({}, { cardio: { run: 15, cycle: null, swim: null, walk: null } }), "cardio")!;
    expect(s.action).toBe("Aim for 10 miles of running this week");
    expect(s.facts).toHaveLength(5);
  });

  it("ignores goals for activities you neither plan nor do", () => {
    expect(status(run({}, { cardio: { run: 5, cycle: 10, swim: null, walk: null } }), "Cardio")).toBe("ok");
  });
});

describe("loadNextSteps", () => {
  it("returns nothing when a read fails, so missing data never looks like missed workouts", async () => {
    expect(await loadNextSteps(fakeSupabase({ workout_sets: [{ error: { message: "down" } }] }), "u", TODAY)).toBeNull();
  });

  it("turns database rows (text numbers, joined dates) into steps", async () => {
    const db = fakeSupabase({
      workout_days: [[day(1, "lift", "Chest")]],
      workout_exercises: [[{ ...bench, workout_days: { weekday: 1 } }]],
      workout_sets: [mondays.flatMap((d) => [1, 2, 3].map(() => ({ exercise_id: "bench", exercise_name: "Bench", weight: "100.00", reps: 8, workout_sessions: { session_date: d } })))],
      profiles: [{ priority_lift_1: "Bench" }],
    });
    const result = await loadNextSteps(db, "u", TODAY);
    expect(result?.steps.map((s) => s.action)).toEqual(["Bench: try 105 lb next time"]);
  });
});
