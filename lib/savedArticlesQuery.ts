import type { SupabaseClient } from "@supabase/supabase-js";
import { isMissingSchemaError } from "./dbErrors";
import { parseSavedArticles, type SavedArticle } from "./savedArticles";

/** Your saved articles, newest first, without their text (that loads when you open one). Empty
 * before the SQL step (20270101000000_saved_articles.sql) has been run; "failed" when it can't be read. */
export async function loadSavedArticles(supabase: SupabaseClient, userId: string): Promise<SavedArticle[] | "failed"> {
  const { data, error } = await supabase
    .from("saved_articles")
    .select("id, saved_on, title, url, exercises")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  if (error) return isMissingSchemaError(error) ? [] : "failed";
  return parseSavedArticles(data);
}
