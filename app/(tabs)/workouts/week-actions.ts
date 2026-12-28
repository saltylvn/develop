"use server";

import { revalidatePath } from "next/cache";
import { currentUserId, failedSave, SIGN_IN_AGAIN, type ActionResult } from "@/lib/actionResult";
import { DATABASE_BEHIND_MESSAGE, isCheckViolation } from "@/lib/dbErrors";
import { createClient } from "@/lib/supabase/server";
import { hasCardio, parseWeekPlan, planCardio, titleAfterChange } from "@/lib/workouts/weekSetup";
import { loadWorkoutDays } from "@/lib/workouts/seed";

// Saves "Your week": which weekdays are lifting, cardio, both, or rest days, and which cardio
// (cycle, run or swim) each cardio day is. Only the days you changed are updated; each day keeps
// its exercises, so switching a day back to lifting restores them.
export async function saveWeekPlan(input: unknown): Promise<ActionResult> {
  // Never trust the browser: all seven days must be there, each with a known kind and cardio.
  const week = parseWeekPlan(input);
  if (!week) return { ok: false, message: "Pick lifting, cycling, running, swimming or rest for every day." };

  const supabase = await createClient();
  const userId = await currentUserId(supabase);
  if (!userId) return SIGN_IN_AGAIN;

  const days = await loadWorkoutDays(supabase, userId);

  // Row Level Security means these updates can only ever touch your own days.
  const results = await Promise.all(
    days.flatMap((day) => {
      const next = week.get(day.weekday)!;
      // A new cardio for the day. Turning cardio off leaves the saved one alone, so turning the
      // same cardio back on brings its target back.
      const newCardio = hasCardio(next.kind) && next.cardio !== null && next.cardio !== planCardio(day.cardio_plan_kind);
      if (next.kind === day.kind && !newCardio) return [];
      return [
        supabase
          .from("workout_days")
          .update({
            kind: next.kind,
            title: titleAfterChange(next.kind, day.title),
            // The old target (say, 1,000 yards) was for the old cardio, so it's cleared.
            ...(newCardio ? { cardio_plan_kind: next.cardio, cardio_plan_distance: null, cardio_plan_unit: null } : {}),
          })
          .eq("id", day.id),
      ];
    }),
  );
  const failed = results.find((result) => result.error);
  if (failed) {
    // A lifting-and-cardio day is refused until its SQL step allows "both": say so plainly.
    if (isCheckViolation(failed.error)) return { ok: false, message: DATABASE_BEHIND_MESSAGE };
    return failedSave(failed.error);
  }

  revalidatePath("/workouts");
  revalidatePath("/plan");
  return { ok: true };
}
