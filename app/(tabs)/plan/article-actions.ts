"use server";

import { revalidatePath } from "next/cache";
import { currentUserId, failedSave, INVALID_DATE, SIGN_IN_AGAIN, type ActionResult } from "@/lib/actionResult";
import { isValidDateKey } from "@/lib/dates";
import { isDemoEmail } from "@/lib/demo";
import { parseExercises, readArticle, withoutExercise, type ArticleExercise } from "@/lib/savedArticles";
import { createClient } from "@/lib/supabase/server";
import { planAddition, type DayExercise } from "@/lib/workouts/addToPlan";
import type { WorkoutDay } from "@/lib/workouts/plan";
import { loadWorkoutDays } from "@/lib/workouts/seed";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Saves an article you pasted on the Plan tab. The exercises are found again here, from the text:
 * what the browser showed is never trusted. Nothing opens the link. */
export async function saveArticle(input: { title: string; url: string; body: string; skip: number[]; date: string }): Promise<ActionResult> {
  if (!isValidDateKey(input?.date)) return INVALID_DATE;
  const read = readArticle(input);
  if (!read.ok) return read;

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims.sub) return SIGN_IN_AGAIN;
  // The database refuses this too: everyone who tries the demo shares one account.
  if (isDemoEmail(data.claims.email, process.env.DEMO_EMAIL)) {
    return { ok: false, message: "The demo is shared, so it can't save articles." };
  }

  const { error } = await supabase.from("saved_articles").insert({ ...read.article, user_id: data.claims.sub, saved_on: input.date });
  if (error) return failedSave(error);
  revalidatePath("/plan");
  return { ok: true };
}

/** The text of one saved article, loaded when you open it. */
export async function loadArticleText(id: string): Promise<{ ok: true; body: string } | { ok: false }> {
  if (typeof id !== "string" || !UUID.test(id)) return { ok: false };
  const supabase = await createClient();
  const userId = await currentUserId(supabase);
  if (!userId) return { ok: false };
  const { data, error } = await supabase.from("saved_articles").select("body").eq("id", id).eq("user_id", userId).maybeSingle();
  return error || typeof data?.body !== "string" ? { ok: false } : { ok: true, body: data.body };
}

export async function removeArticle(id: string): Promise<ActionResult> {
  if (typeof id !== "string" || !UUID.test(id)) return { ok: false, message: "Couldn't find that article." };
  const supabase = await createClient();
  const userId = await currentUserId(supabase);
  if (!userId) return SIGN_IN_AGAIN;
  const { error } = await supabase.from("saved_articles").delete().eq("id", id).eq("user_id", userId);
  if (error) return failedSave(error);
  revalidatePath("/plan");
  return { ok: true };
}

/** Takes one exercise out of a saved article: off its list, and its how-to out of the text the coach reads. */
export async function removeArticleExercise(id: string, name: string): Promise<ActionResult> {
  if (typeof id !== "string" || !UUID.test(id) || typeof name !== "string") return { ok: false, message: "Couldn't find that exercise." };
  const supabase = await createClient();
  const userId = await currentUserId(supabase);
  if (!userId) return SIGN_IN_AGAIN;
  const { data } = await supabase.from("saved_articles").select("body, exercises").eq("id", id).eq("user_id", userId).maybeSingle();
  const exercises = parseExercises(data?.exercises);
  if (typeof data?.body !== "string" || !exercises.some((e) => e.name === name)) return { ok: false, message: "Couldn't find that exercise. Reload the page." };
  const body = withoutExercise(data.body, name);
  if (!body) return { ok: false, message: "That's all the text there is. Remove the whole upload instead." };
  const { error } = await supabase
    .from("saved_articles")
    .update({ body, exercises: exercises.filter((e) => e.name !== name) })
    .eq("id", id)
    .eq("user_id", userId);
  if (error) return failedSave(error);
  revalidatePath("/plan");
  return { ok: true };
}

/** Your seven days and the exercises on each, to show what "Add to my plan" will change. */
export async function loadPlanToAddTo(): Promise<{ ok: true; days: WorkoutDay[]; exercises: DayExercise[] } | { ok: false }> {
  const supabase = await createClient();
  const userId = await currentUserId(supabase);
  if (!userId) return { ok: false };
  const [days, { data, error }] = await Promise.all([
    loadWorkoutDays(supabase, userId),
    supabase.from("workout_exercises").select("day_id, name, target_sets, rep_min, rep_max, position").eq("user_id", userId).order("position"),
  ]);
  return error || days.length === 0 ? { ok: false } : { ok: true, days, exercises: data as DayExercise[] };
}

/** Adds exercises from a saved article to the end of one day. The sets and reps come from the saved
 * article, not from the browser; nothing already on that day is changed. */
export async function addToPlan(input: { articleId: string; dayId: string; names: string[] }): Promise<ActionResult> {
  const { articleId, dayId, names } = input ?? {};
  if (!UUID.test(String(articleId)) || !UUID.test(String(dayId)) || !Array.isArray(names) || names.length === 0) {
    return { ok: false, message: "Pick at least one exercise and a day." };
  }
  const supabase = await createClient();
  const userId = await currentUserId(supabase);
  if (!userId) return SIGN_IN_AGAIN;
  const [article, dayRow, existing] = await Promise.all([
    supabase.from("saved_articles").select("exercises").eq("id", articleId).eq("user_id", userId).maybeSingle(),
    supabase.from("workout_days").select("id, weekday, kind, title").eq("id", dayId).eq("user_id", userId).maybeSingle(),
    supabase.from("workout_exercises").select("name, position").eq("day_id", dayId).eq("user_id", userId),
  ]);
  const day = dayRow.data as WorkoutDay | null;
  if (!article.data || !day || existing.error) return { ok: false, message: "Couldn't load your plan. Please try again." };
  const picked: ArticleExercise[] = parseExercises(article.data.exercises).filter((e) => names.includes(e.name));
  const change = planAddition(day, existing.data, picked);
  if ("problem" in change) return { ok: false, message: change.problem };
  if (change.add.length === 0) return { ok: false, message: "Those are already on that day." };

  const start = Math.max(-1, ...existing.data.map((e) => e.position as number)) + 1;
  const { error } = await supabase.from("workout_exercises").insert(
    change.add.map((e, i) => ({
      user_id: userId,
      day_id: day.id,
      position: start + i,
      name: e.name,
      target_sets: e.sets,
      rep_min: e.rep_min,
      rep_max: e.rep_max,
    })),
  );
  if (error) return failedSave(error);
  if (change.becomes) {
    const { error: dayError } = await supabase.from("workout_days").update(change.becomes).eq("id", day.id).eq("user_id", userId);
    if (dayError) return { ok: false, message: "The exercises were added, but the day is still not a lifting day. Turn on Lift for it in Your week." };
  }
  for (const path of ["/plan", "/workouts", "/workouts/plan"]) revalidatePath(path);
  return { ok: true };
}
