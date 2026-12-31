"use server";

import { revalidatePath } from "next/cache";
import { currentUserId, failedSave, INVALID_DATE, SAVE_FAILED, SIGN_IN_AGAIN, type ActionResult } from "@/lib/actionResult";
import { DEMO_PANEL, EMPTY_PANEL, type CoachPanelData } from "@/lib/coach";
import { isValidDateKey } from "@/lib/dates";
import { isDemoEmail } from "@/lib/demo";
import { isAdviceAction, isAdviceState, MAX_ADVICE, type AdviceAction, type AdviceState } from "@/lib/liftingAdvice";
import { loadNextSteps } from "@/lib/nextStepsQuery";
import type { NextSteps } from "@/lib/nextSteps";
import { createClient } from "@/lib/supabase/server";
import { loadCoachPanel } from "@/lib/workouts/queries";

// Thumbs up or down on one of your coach's notes. The database only lets you rate your own.
export async function rateCoachNote(input: {
  kind: "daily" | "weekly" | "workouts";
  forDate: string;
  feedback: "up" | "down";
}): Promise<ActionResult> {
  // Never trust the browser: check everything it sent.
  if (input.kind !== "daily" && input.kind !== "weekly" && input.kind !== "workouts") return { ok: false, message: "Unknown note." };
  if (input.feedback !== "up" && input.feedback !== "down") return { ok: false, message: "Pick thumbs up or down." };
  if (!isValidDateKey(input.forDate)) return INVALID_DATE;

  const supabase = await createClient();
  const userId = await currentUserId(supabase);
  if (!userId) return SIGN_IN_AGAIN;

  const { data, error } = await supabase.rpc("rate_coach_note", {
    p_kind: input.kind,
    p_for_date: input.forDate,
    p_feedback: input.feedback,
  });
  if (error || data !== true) return SAVE_FAILED;

  return { ok: true };
}

// Apply, skip or undo one of your coach's suggestions for your lifting plan. The browser only says
// which suggestion: the new sets, reps or exercise come from the saved advice, inside the database,
// which also refuses ("stale") if you've changed that exercise since.
export async function decideLiftingAdvice(input: {
  forDate: string;
  item: number;
  action: AdviceAction;
}): Promise<{ ok: true; state: AdviceState } | { ok: false; message: string }> {
  // Never trust the browser: check everything it sent.
  if (!isValidDateKey(input.forDate)) return { ok: false, message: "Invalid date." };
  if (!Number.isInteger(input.item) || input.item < 0 || input.item >= MAX_ADVICE) return { ok: false, message: "Unknown suggestion." };
  if (!isAdviceAction(input.action)) return { ok: false, message: "Unknown choice." };

  const supabase = await createClient();
  if (!(await currentUserId(supabase))) return { ok: false, message: "Please sign in again." };

  const { data, error } = await supabase.rpc("decide_lifting_advice", {
    p_for_date: input.forDate,
    p_item: input.item,
    p_action: input.action,
  });
  if (error) {
    const failed = failedSave(error);
    return failed.ok ? { ok: false, message: "Couldn't save. Please try again." } : failed;
  }
  if (!isAdviceState(data)) return { ok: false, message: "That suggestion isn't there any more. Reload the page." };
  revalidatePath("/plan");
  revalidatePath("/workouts");
  return { ok: true, state: data };
}

// The coach's note for a day and what to do next, loaded when you open the coach (from any tab). The
// demo account never gets real notes, so it gets a fixed sample; its next steps come from its sample log.
export async function loadCoach(day: string): Promise<{ panel: CoachPanelData; steps: NextSteps | null; demo: boolean }> {
  const nothing = { panel: EMPTY_PANEL, steps: null, demo: false };
  if (!isValidDateKey(day)) return nothing;
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims.sub) return nothing;
  const demo = isDemoEmail(claims.claims.email, process.env.DEMO_EMAIL) && DEMO_PANEL.daily !== null;
  const [panel, steps] = await Promise.all([
    demo ? { ...DEMO_PANEL, daily: { ...DEMO_PANEL.daily!, forDate: day } } : loadCoachPanel(supabase, day),
    loadNextSteps(supabase, claims.claims.sub, day),
  ]);
  return { panel, steps, demo };
}
