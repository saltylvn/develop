// "Add to my plan" on a saved article: which of its exercises go on which day, and what that day
// looks like afterwards. Only ever adds: nothing already in your plan is changed or removed. Pure,
// and used twice: to show you the change, and again on the server to make it.
import { hasLift, kindFrom, hasCardio, titleAfterChange } from "./weekSetup";
import { MAX_EXERCISES, type WorkoutDay } from "./plan";
import type { ArticleExercise } from "../savedArticles";

export type DayExercise = { day_id: string; name: string; target_sets: number | null; rep_min: number | null; rep_max: number | null; position: number };
export type Addition = {
  /** What to add, in the article's order, below what's already there. */
  add: ArticleExercise[];
  /** Picked, but already on that day under the same name. */
  already: string[];
  /** Set when the day isn't a lifting day yet. */
  becomes: { kind: WorkoutDay["kind"]; title: string } | null;
};

const key = (name: string) => name.trim().toLowerCase().replace(/’/g, "'");

export function planAddition(day: WorkoutDay, existing: { name: string }[], picked: ArticleExercise[]): Addition | { problem: string } {
  const there = new Set(existing.map((e) => key(e.name)));
  const add = picked.filter((e) => !there.has(key(e.name)));
  const already = picked.filter((e) => there.has(key(e.name))).map((e) => e.name);
  if (existing.length + add.length > MAX_EXERCISES) {
    return { problem: `A day holds up to ${MAX_EXERCISES} exercises: it has ${existing.length} now. Pick fewer.` };
  }
  if (hasLift(day.kind)) return { add, already, becomes: null };
  const kind = kindFrom(true, hasCardio(day.kind));
  return { add, already, becomes: { kind, title: titleAfterChange(kind, day.title) } };
}
