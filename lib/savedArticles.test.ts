import { describe, expect, it } from "vitest";
import { cleanUrl, findExercises, MAX_BODY, parseSavedArticles, readArticle, siteName, withoutExercise } from "./savedArticles";
import { loadSavedArticles } from "./savedArticlesQuery";
import { fakeSupabase } from "./testing/fakeSupabase";

const ex = (name: string, sets: number, rep_min: number | null = null, rep_max = rep_min) => ({ name, sets, rep_min, rep_max });

describe("findExercises", () => {
  it("reads a name and its sets on one line", () => {
    const text = [
      "Bench Press: 3 sets of 8-10 reps",
      "• Incline Dumbbell Press – 4 x 12",
      "A1) Cable Row 3×8–12",
      "Pull-Up (3 sets of 6 to 8 reps)",
      "Lateral Raise, 3-4 sets of 15",
    ].join("\n");
    expect(findExercises(text)).toEqual([
      ex("Bench Press", 3, 8, 10),
      ex("Incline Dumbbell Press", 4, 12),
      ex("Cable Row", 3, 8, 12),
      ex("Pull-Up", 3, 6, 8),
      ex("Lateral Raise", 3, 15),
    ]);
  });

  it("uses the heading above when the numbers stand alone", () => {
    const text = `The Workout

1. Barbell Back Squat
Why: It builds your whole lower body.
How to Do It:
Stand with your feet shoulder-width apart.
Sets and Reps: 3 sets of 6 to 8 reps

Romanian Deadlift
Do 3 sets of 10 reps.

Sets: 4 | Reps: 12`;
    // The last line has no exercise of its own, so it's left out instead of guessed.
    expect(findExercises(text)).toEqual([ex("Barbell Back Squat", 3, 6, 8), ex("Romanian Deadlift", 3, 10)]);
  });

  it("reads a table copied from a page", () => {
    expect(findExercises("Exercise\tSets\tReps\tRest\nGoblet Squat\t3\t8-10\t90 sec\nPlank\t3\t30 sec\t60 sec")).toEqual([
      ex("Goblet Squat", 3, 8, 10),
      ex("Plank", 3),
    ]);
  });

  it("keeps sets but not reps for timed work", () => {
    expect(findExercises("Plank: 3 sets of 30 seconds\nDead Hang 3 x 45 sec")).toEqual([ex("Plank", 3), ex("Dead Hang", 3)]);
  });

  it("leaves sentences and lifted weights alone", () => {
    const text = `Build a bigger chest
For most lifters who want to grow, research points to 3 sets of 10 reps.
I recommend that you start with 3 sets of 10.
He pressed 2 x 100 lbs dumbbells.`;
    expect(findExercises(text)).toEqual([]);
  });

  it("lists an exercise once, and stays quick on a very long paste", () => {
    expect(findExercises("Squat 3x5\nSquat 5x5")).toEqual([ex("Squat", 3, 5)]);
    const start = performance.now();
    findExercises("1 ".repeat(MAX_BODY / 2));
    findExercises("sets ".repeat(MAX_BODY / 5));
    expect(performance.now() - start).toBeLessThan(1000);
  });
});

describe("cleanUrl", () => {
  it("keeps https, upgrades http, adds a missing https:// and drops tracking", () => {
    expect(cleanUrl(" https://www.menshealth.com/fitness/a1/?utm_source=x&p=2 ")).toBe("https://www.menshealth.com/fitness/a1/?p=2");
    expect(cleanUrl("http://example.com/a")).toBe("https://example.com/a");
    expect(cleanUrl("menshealth.com/a")).toBe("https://menshealth.com/a");
    expect(cleanUrl("")).toBe("");
  });
  it("refuses anything that isn't a web address", () => {
    for (const bad of ["javascript:alert(1)", "data:text/html,x", "not a link", "https://user:pw@example.com/"]) expect(cleanUrl(bad)).toBeNull();
  });
  it("names the site", () => {
    expect(siteName("https://www.menshealth.com/fitness/a1/")).toBe("menshealth.com");
    expect(siteName(null)).toBeNull();
  });
});

describe("readArticle", () => {
  const good = { title: " Push  day ", url: "", body: "Bench Press 3x8\nDips 3x10", skip: [] };
  it("cleans an article and leaves out the exercises you removed", () => {
    expect(readArticle({ ...good, skip: [0] })).toEqual({
      ok: true,
      article: { title: "Push day", url: null, body: "Bench Press 3x8\nDips 3x10", exercises: [ex("Dips", 3, 10)] },
    });
  });
  it("saves an article with no exercises in it", () => {
    expect(readArticle({ ...good, body: "Sleep matters." })).toMatchObject({ ok: true, article: { exercises: [] } });
  });
  it("says what's missing", () => {
    for (const bad of [null, {}, { ...good, title: " " }, { ...good, body: "" }, { ...good, url: "nope" }, { ...good, body: "x".repeat(MAX_BODY + 1) }]) {
      expect(readArticle(bad).ok).toBe(false);
    }
  });
});

describe("saved rows", () => {
  const row = { id: "a", saved_on: "2027-01-01", title: "Push day", url: "https://example.com/", exercises: [ex("Dips", 3, 10), { sets: 1 }] };
  it("are read defensively", () => {
    expect(parseSavedArticles([row, { id: 1 }, null])).toEqual([
      { id: "a", savedOn: "2027-01-01", title: "Push day", url: "https://example.com/", exercises: [ex("Dips", 3, 10)] },
    ]);
  });
  it("are empty before the SQL step, and say so when they can't be read", async () => {
    const load = (answer: unknown) => loadSavedArticles(fakeSupabase({ saved_articles: [answer] }), "u");
    expect(await load([row])).toHaveLength(1);
    expect(await load({ error: { code: "PGRST205" } })).toEqual([]);
    expect(await load({ error: { code: "XX000" } })).toBe("failed");
  });
});

// Made up, in the layout fitness magazines use.
const MAGAZINE = `Upper (Chest and Back)
FRIDAY:
Directions: Warm up, then do 3 sets of jumping jacks.

Slow Ring Row: Hang from the rings, body straight. Pull up, then take 3 seconds to lower. That's 1 rep.
Do 4 sets of 6 to 8 per side.
No rings? Use a bar.

Tempo Box Squat: Sit back to the box. That's 1 rep. Do 10 to 12.
3-Point Press: Press with one arm. That's 1 rep; do 8 to 10 per side.
Superset (3 sets)

Wall Sit Pushup: Do 50 total reps.

EXERCISE\tWORK\tSET 1
SLOW RING ROW\t6-8 reps
per side
SET 2\tSET 3\tSET 4`;

describe("a magazine's layout", () => {
  it("finds the name at the start of the paragraph, and a superset's shared sets", () => {
    expect(findExercises(MAGAZINE)).toEqual([
      { name: "Slow Ring Row", sets: 4, rep_min: 6, rep_max: 8 },
      { name: "Tempo Box Squat", sets: 3, rep_min: 10, rep_max: 12 },
      { name: "3-Point Press", sets: 3, rep_min: 8, rep_max: 10 },
      { name: "Wall Sit Pushup", sets: null, rep_min: 50, rep_max: 50 },
    ]);
  });
  it("doesn't take a label for an exercise", () => {
    expect(findExercises("Front Squat\nTempo: Three seconds down.\nPro tip: Stay tall.\nSets and reps: 3 x 8")).toEqual([
      { name: "Front Squat", sets: 3, rep_min: 8, rep_max: 8 },
    ]);
  });
});

describe("withoutExercise", () => {
  it("takes out the exercise's own lines and nothing else", () => {
    const left = withoutExercise(MAGAZINE, "slow ring row");
    expect(left).not.toContain("Hang from the rings");
    expect(left).not.toContain("4 sets");
    expect(left).toContain("Tempo Box Squat: Sit back");
    expect(findExercises(left).map((e) => e.name)).toEqual(["Tempo Box Squat", "3-Point Press", "Wall Sit Pushup"]);
  });
  it("takes out every place it's given, and a heading with its sets", () => {
    expect(withoutExercise("Week 1\nSquat\n3 sets of 5\n\nRow: 3 x 8\n\nWeek 2\nSquat\n4 sets of 5", "Squat")).toBe("Week 1\n\nRow: 3 x 8\n\nWeek 2");
  });
});
