import { describe, expect, it } from "vitest";
import {
  dayTitle,
  editableDayName,
  isBlankWeek,
  kindWord,
  parseDayName,
  parseWeekPlan,
  titleAfterChange,
  toggleCardio,
  toggleLift,
  type DayPlan,
} from "./weekSetup";

describe("dayTitle", () => {
  it("names cardio and rest days by their kind", () => {
    expect(dayTitle({ kind: "cardio", title: "Legs" })).toBe("Cardio");
    expect(dayTitle({ kind: "rest", title: "Rest Day" })).toBe("Recovery Day");
  });

  it("uses a lifting day's own name, or 'Lifting' for a generic one", () => {
    expect(dayTitle({ kind: "lift", title: "Legs" })).toBe("Legs");
    expect(dayTitle({ kind: "lift", title: "Cardio" })).toBe("Lifting");
  });

  it("adds '+ Cardio' to a day with both", () => {
    expect(dayTitle({ kind: "both", title: "Legs" })).toBe("Legs + Cardio");
    expect(dayTitle({ kind: "both", title: "Lifting" })).toBe("Lifting + Cardio");
  });
});

describe("titleAfterChange", () => {
  it("gives a new lifting day a lifting name and keeps real names", () => {
    expect(titleAfterChange("lift", "Cardio")).toBe("Lifting");
    expect(titleAfterChange("lift", "Recovery Day")).toBe("Lifting");
    expect(titleAfterChange("cardio", "Legs")).toBe("Legs");
    expect(titleAfterChange("lift", "Legs")).toBe("Legs");
  });
});

describe("parseDayName", () => {
  it("keeps your name, tidying extra spaces", () => {
    expect(parseDayName("  Push   day ")).toBe("Push day");
    expect(parseDayName("Chest & Back")).toBe("Chest & Back");
  });

  it("turns a blank name into 'Lifting' and refuses one that's too long", () => {
    expect(parseDayName("   ")).toBe("Lifting");
    expect(parseDayName(undefined)).toBe("Lifting");
    expect(parseDayName("x".repeat(41))).toBeNull();
  });
});

describe("editableDayName", () => {
  it("shows a real name, and an empty box for a generic one", () => {
    expect(editableDayName("Legs")).toBe("Legs");
    expect(editableDayName("Lifting")).toBe("");
    expect(editableDayName("Recovery Day")).toBe("");
  });
});

describe("isBlankWeek", () => {
  it("is true only when no day is a lifting or cardio day", () => {
    expect(isBlankWeek([{ kind: "rest" }, { kind: "rest" }])).toBe(true);
    expect(isBlankWeek([{ kind: "rest" }, { kind: "cardio" }])).toBe(false);
  });
});

describe("parseWeekPlan", () => {
  const day = (kind: string, cardio: string | null = null) => ({ kind, cardio });
  const good = {
    1: day("lift"),
    2: day("cardio", "cycle"),
    3: day("lift"),
    4: day("both", "run"),
    5: day("lift"),
    6: day("cardio", "swim"),
    7: day("rest"),
  };

  it("reads Monday to Sunday with each cardio day's choice", () => {
    const week = parseWeekPlan(good);
    expect(week?.get(1)).toEqual({ kind: "lift", cardio: null });
    expect(week?.get(2)).toEqual({ kind: "cardio", cardio: "cycle" });
    expect(week?.get(4)).toEqual({ kind: "both", cardio: "run" });
    expect(week?.get(7)).toEqual({ kind: "rest", cardio: null });
  });

  it("allows a cardio day with no choice yet, and drops a choice from a day without cardio", () => {
    expect(parseWeekPlan({ ...good, 2: day("cardio") })?.get(2)).toEqual({ kind: "cardio", cardio: null });
    expect(parseWeekPlan({ ...good, 1: day("lift", "run") })?.get(1)).toEqual({ kind: "lift", cardio: null });
  });

  it("rejects missing days, unknown kinds and unknown cardio", () => {
    expect(parseWeekPlan({ ...good, 6: undefined })).toBeNull();
    expect(parseWeekPlan({ ...good, 7: undefined })).toBeNull(); // Sunday must be sent too
    expect(parseWeekPlan({ ...good, 3: day("yoga") })).toBeNull();
    expect(parseWeekPlan({ ...good, 2: day("cardio", "walk") })).toBeNull(); // walks are for rest days
    expect(parseWeekPlan({ ...good, 2: "cardio" })).toBeNull();
    expect(parseWeekPlan(null)).toBeNull();
    expect(parseWeekPlan([day("lift")])).toBeNull();
  });
});

describe("kindWord", () => {
  it("names a cardio day by its cardio when one is chosen", () => {
    expect(kindWord("cardio", "cycle")).toBe("cycle");
    expect(kindWord("cardio", null)).toBe("cardio");
    expect(kindWord("cardio", "walk")).toBe("cardio");
  });

  it("uses the kind for the rest", () => {
    expect(kindWord("lift", "run")).toBe("lift");
    expect(kindWord("both", "run")).toBe("both");
    expect(kindWord("rest", null)).toBe("rest");
  });
});

describe("toggleLift and toggleCardio", () => {
  const lift: DayPlan = { kind: "lift", cardio: null };
  const cycle: DayPlan = { kind: "cardio", cardio: "cycle" };
  const rest: DayPlan = { kind: "rest", cardio: null };

  it("turns a rest day on in any row", () => {
    expect(toggleLift([rest], 0)).toEqual([lift]);
    expect(toggleCardio([rest], 0, "run")).toEqual([{ kind: "cardio", cardio: "run" }]);
  });

  it("adding the other kind makes a day both, and keeps its cardio", () => {
    expect(toggleCardio([lift], 0, "swim")).toEqual([{ kind: "both", cardio: "swim" }]);
    expect(toggleLift([cycle], 0)).toEqual([{ kind: "both", cardio: "cycle" }]);
  });

  it("a day has one cardio: tapping another row switches to it", () => {
    expect(toggleCardio([cycle], 0, "run")).toEqual([{ kind: "cardio", cardio: "run" }]);
    expect(toggleCardio([{ kind: "both", cardio: "cycle" }], 0, "swim")).toEqual([{ kind: "both", cardio: "swim" }]);
  });

  it("tapping the cardio that's on turns cardio off and leaves lifting", () => {
    expect(toggleCardio([cycle], 0, "cycle")).toEqual([rest]);
    expect(toggleCardio([{ kind: "both", cardio: "run" }], 0, "run")).toEqual([lift]);
    expect(toggleLift([{ kind: "both", cardio: "run" }], 0)).toEqual([{ kind: "cardio", cardio: "run" }]);
  });

  it("a cardio day with no choice yet takes the row you tap", () => {
    expect(toggleCardio([{ kind: "cardio", cardio: null }], 0, "cycle")).toEqual([cycle]);
  });

  it("only changes the day you tapped", () => {
    expect(toggleLift([lift, cycle, rest], 2)).toEqual([lift, cycle, lift]);
  });
});
