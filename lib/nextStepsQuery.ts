import type { SupabaseClient } from "@supabase/supabase-js";
import { addDays } from "./dates";
import { HISTORY_DAYS, nextSteps, type NextSteps } from "./nextSteps";
import { priorityNames } from "./priorityLifts";
import type { WorkoutDay } from "./workouts/plan";

const asNumber = (value: unknown): number | null => (value === null || value === undefined ? null : Number(value));

// A joined row comes back as one object (or a one-item list).
function joined<T>(value: unknown): T | undefined {
  return (Array.isArray(value) ? value[0] : value) as T | undefined;
}

/**
 * Reads what "What to do next" needs, all at the same time, and works out the steps. Null when any
 * read fails: missing data must never look like "you did nothing".
 */
export async function loadNextSteps(supabase: SupabaseClient, userId: string, today: string): Promise<NextSteps | null> {
  const [days, exercises, sets, cardio, weighIns, food, profile] = await Promise.all([
    supabase.from("workout_days").select("id, weekday, kind, title, cardio_plan_kind").order("weekday"),
    supabase
      .from("workout_exercises")
      .select("id, name, target_sets, rep_min, rep_max, workout_days!inner(weekday)")
      .order("position", { ascending: true }),
    supabase
      .from("workout_sets")
      .select("exercise_id, exercise_name, weight, reps, workout_sessions!inner(session_date)")
      .gte("workout_sessions.session_date", addDays(today, -HISTORY_DAYS))
      .lte("workout_sessions.session_date", today)
      .order("created_at", { ascending: false }) // newest first, so the row limit can only cut the oldest
      .limit(1000),
    supabase.from("cardio_logs").select("log_date, kind, distance, distance_unit").gte("log_date", addDays(today, -35)).lte("log_date", today),
    supabase
      .from("weight_logs")
      .select("log_date, weight_lb")
      .gte("log_date", addDays(today, -HISTORY_DAYS))
      .lte("log_date", today)
      .order("log_date", { ascending: true }),
    supabase.from("food_entries").select("entry_date, calories, protein_g").gte("entry_date", addDays(today, -14)).lte("entry_date", today),
    // "*" so this still works before every goal column exists.
    supabase.from("profiles").select("*").eq("id", userId).maybeSingle(),
  ]);
  if ([days, exercises, sets, cardio, weighIns, food, profile].some((result) => result.error)) return null;

  const goals = profile.data;
  return nextSteps({
    today,
    days: (days.data ?? []) as WorkoutDay[],
    exercises: (exercises.data ?? []).map((row) => ({
      id: row.id as string,
      weekday: joined<{ weekday: number }>(row.workout_days)?.weekday ?? 0,
      name: row.name as string,
      target_sets: row.target_sets as number | null,
      rep_min: row.rep_min as number | null,
      rep_max: row.rep_max as number | null,
    })),
    sets: (sets.data ?? []).flatMap((row) => {
      const date = joined<{ session_date: string }>(row.workout_sessions)?.session_date;
      return date
        ? [{ date, exercise_id: row.exercise_id as string | null, name: row.exercise_name as string, weight: asNumber(row.weight), reps: asNumber(row.reps) }]
        : [];
    }),
    cardio: (cardio.data ?? []).map((row) => ({
      date: row.log_date as string,
      kind: row.kind as string,
      distance: asNumber(row.distance),
      distance_unit: row.distance_unit as string | null,
    })),
    weighIns: (weighIns.data ?? []).map((row) => ({ date: row.log_date as string, pounds: Number(row.weight_lb) })),
    food: (food.data ?? []).map((row) => ({ date: row.entry_date as string, calories: Number(row.calories ?? 0), protein: Number(row.protein_g ?? 0) })),
    goals: {
      calories: asNumber(goals?.calorie_goal),
      protein: asNumber(goals?.protein_goal_g),
      targetWeight: asNumber(goals?.target_weight_lb),
      pace: asNumber(goals?.weight_pace_lb_week),
      cardio: {
        run: asNumber(goals?.weekly_run_miles),
        cycle: asNumber(goals?.weekly_cycle_miles),
        swim: asNumber(goals?.weekly_swim_yards),
        walk: asNumber(goals?.weekly_walk_miles),
      },
      priorityLifts: priorityNames(goals),
    },
  });
}
