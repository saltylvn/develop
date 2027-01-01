"use server";

import { revalidatePath } from "next/cache";
import { currentUserId, failedSave, INVALID_DATE, SIGN_IN_AGAIN, type ActionResult } from "@/lib/actionResult";
import { isValidDateKey } from "@/lib/dates";
import { isDemoEmail } from "@/lib/demo";
import { readArticle } from "@/lib/savedArticles";
import { createClient } from "@/lib/supabase/server";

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
