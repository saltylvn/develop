// Articles you add by hand on the Plan tab: you paste the text of an article you've read, and
// these rules pick out its exercises, sets and reps. Like "add a job by hand" in Atlas, nothing
// opens the link and no AI is needed here. (Your coach on the Raspberry Pi reads your articles later,
// before the ones it finds itself: coach.saved_articles in 20270101000000_saved_articles.sql.) Pure: text in, a cleaned article (or why not) out.
import { isValidDateKey } from "./dates";

export type ArticleExercise = { name: string; sets: number | null; rep_min: number | null; rep_max: number | null };
/** One row of your list. The text itself is loaded only when you open it. */
export type SavedArticle = { id: string; savedOn: string; title: string; url: string | null; exercises: ArticleExercise[] };
export type CleanArticle = { title: string; url: string | null; body: string; exercises: ArticleExercise[] };

export const MAX_BODY = 60_000;
export const MAX_TITLE = 200;
const MAX_FOUND = 30;
const MAX_NAME = 60;

// --- Finding exercises -------------------------------------------------------------------------

const RANGE = String.raw`(\d{1,3})(?:\s*(?:-|–|—|to)\s*(\d{1,3}))?`;
const TIME = String.raw`\s*-?\s*(?:seconds?|secs?|s|minutes?|mins?)\b`;
// "3 sets of 8 to 10 reps", "3-4 sets x 10", "3 sets, 30 seconds", "3 sets"
const SETS_OF = new RegExp(String.raw`\b(\d{1,2})(?:\s*(?:-|–|—|to)\s*\d{1,2})?\s+sets?\b(?:\s*(?:of|x|×|,|:|\||-|–|—)?\s*${RANGE}(${TIME})?)?`, "i");
// "3 x 8-10", "4x12", "3 × 30 sec"
const TIMES = new RegExp(String.raw`\b(\d{1,2})\s*[x×]\s*${RANGE}(${TIME})?(?![\d.]|\s*(?:lbs?|kg|inch|feet|ft)\b)`, "i");
// "Sets: 3 | Reps: 8-10", "Sets 3 Reps 8-10"
const LABELLED = new RegExp(String.raw`\bsets?\s*[:=-]?\s*(\d{1,2})\b(?:\D{0,12}\breps?\s*[:=-]?\s*${RANGE}(${TIME})?)?`, "i");

// Words that start an instruction or a sentence, not an exercise's name.
const NOT_A_NAME =
  /^(?:sets?|reps?|rest|do|perform|complete|aim|try|start|shoot|begin|work|repeat|use|then|and|for|with|after|before|if|when|i|i'd|you|your|we|it|this|that|these|those|the|a|an|in|on|at|to|of|most|beginners?|advanced|total|up|about|around|how|why|what|directions?|instructions?|equipment|advertisement|ad|form|tips?|benefits?|muscles?|exercises?|workout|related|read|watch|shop|save|share|prescription|volume|duration|time|week|day|round|step)\b/i;

const tidyName = (raw: string): string =>
  raw
    .replace(/^\s*(?:[-•*·▪●]|\(?\d{1,2}[.)]|[A-Z]?\d{1,2}[.):]|[A-H][.)])\s+/, "") // "1. ", "• ", "A1) "
    .replace(/[\s:;,.|(\[–—-]+$/, "")
    .replace(/\s+/g, " ")
    .trim();

/** Could these words be an exercise's name? Short, starts with a letter, and isn't an instruction. */
function asName(raw: string): string | null {
  const name = tidyName(raw);
  if (name.length < 3 || name.length > MAX_NAME || name.split(" ").length > 8) return null;
  if (!/^[A-Za-z]/.test(name) || /[.!?]/.test(name) || NOT_A_NAME.test(name)) return null;
  return name;
}

const between = (n: number, max: number): number | null => (n >= 1 && n <= max ? n : null);

function counts(sets: string, low: string | undefined, high: string | undefined, timed: string | undefined) {
  // A hold or an interval ("3 sets of 30 seconds") has sets but no reps.
  const min = timed || !low ? null : between(Number(low), 100);
  const max = min === null ? null : high ? between(Number(high), 100) : min;
  const ok = min !== null && max !== null && min <= max;
  return { sets: between(Number(sets), 20), rep_min: ok ? min : null, rep_max: ok ? max : null };
}

/** A table row copied from a web page ("Bench press<tab>3<tab>8-10"). */
function tableRow(line: string): ArticleExercise | null {
  const cells = line.split("\t").map((cell) => cell.trim());
  if (cells.length < 3) return null;
  const at = cells.findIndex((cell, i) => i > 0 && /^\d{1,2}$/.test(cell));
  const reps = at > 0 ? new RegExp(`^${RANGE}(${TIME})?`, "i").exec(cells[at + 1] ?? "") : null;
  const name = at > 0 ? asName(cells[at - 1]) : null;
  return name && reps ? { name, ...counts(cells[at], reps[1], reps[2], reps[3]) } : null;
}

/**
 * The exercises in a pasted article, in order, each once. An exercise's name is either on the same
 * line as its sets ("Bench press: 3 x 8-10") or the heading above them ("1. Bench Press", then
 * "Sets and reps: 3 sets of 8 to 10"). Numbers with no name nearby are left out, not guessed.
 */
export function findExercises(text: string): ArticleExercise[] {
  const found: ArticleExercise[] = [];
  const seen = new Set<string>();
  let heading: string | null = null; // the last short line that could be a name
  const add = (exercise: ArticleExercise) => {
    const key = exercise.name.toLowerCase();
    if (exercise.sets === null || seen.has(key) || found.length >= MAX_FOUND) return;
    seen.add(key);
    found.push(exercise);
  };

  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/\u00a0/g, " ").trimEnd();
    if (!line.trim()) continue;
    const row = tableRow(line);
    if (row) {
      add(row);
      continue;
    }
    const match = SETS_OF.exec(line) ?? TIMES.exec(line) ?? LABELLED.exec(line);
    if (!match) {
      if (!/[.!?]\s*$/.test(line)) heading = asName(line) ?? heading; // a sentence isn't a heading
      continue;
    }
    const before = line.slice(0, match.index);
    const inline = asName(before);
    // Words before the numbers that aren't a name mean a sentence. It still counts when it's short
    // ("Do 3 sets of 10 reps", "Sets and reps: 3 x 10") and sits under a heading.
    const name = inline ?? (before.trim().split(/\s+/).length <= 4 ? heading : null);
    if (name) add({ name, ...counts(match[1], match[2], match[3], match[4]) });
    if (!inline) heading = null; // one set of numbers per heading
  }
  return found;
}

// --- Checking what was sent --------------------------------------------------------------------

/** A web address in a safe form (https only), "" when blank, or null when it isn't one. */
export function cleanUrl(raw: string): string | null {
  const typed = raw.trim();
  if (!typed) return "";
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(typed) ? typed : `https://${typed}`);
    if (url.protocol === "http:") url.protocol = "https:";
    if (url.protocol !== "https:" || !url.hostname.includes(".") || url.username || url.password) return null;
    for (const key of [...url.searchParams.keys()]) if (/^utm_/i.test(key)) url.searchParams.delete(key);
    return url.href.length <= 500 ? url.href : null;
  } catch {
    return null;
  }
}

/** "menshealth.com": where an article is from, for the line under its title. */
export function siteName(url: string | null): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

export type ArticleRead = { ok: true; article: CleanArticle } | { ok: false; message: string };

/** Checks an article sent by the form. `skip` holds the places (from 0) of found exercises you took out. */
export function readArticle(input: unknown): ArticleRead {
  const { title, url, body, skip } = (typeof input === "object" && input !== null ? input : {}) as Record<string, unknown>;
  const cleanTitle = typeof title === "string" ? title.trim().replace(/\s+/g, " ") : "";
  if (!cleanTitle) return { ok: false, message: "Add the article's title." };
  if (cleanTitle.length > MAX_TITLE) return { ok: false, message: `The title can be up to ${MAX_TITLE} characters.` };
  const link = typeof url === "string" ? cleanUrl(url) : "";
  if (link === null) return { ok: false, message: "That link doesn't look right. Paste the article's web address, or leave it blank." };
  // Postgres can't store the NUL character.
  const text = typeof body === "string" ? body.replace(/\u0000/g, "").trim() : "";
  if (!text) return { ok: false, message: "Paste the article's text." };
  if (text.length > MAX_BODY) return { ok: false, message: `That's too long: paste up to ${MAX_BODY.toLocaleString("en-US")} characters.` };
  const skipped = new Set(Array.isArray(skip) ? skip : []);
  return {
    ok: true,
    article: { title: cleanTitle, url: link || null, body: text, exercises: findExercises(text).filter((_, i) => !skipped.has(i)) },
  };
}

// --- Reading what was saved --------------------------------------------------------------------

const count = (v: unknown): number | null => (Number.isInteger(v) ? (v as number) : null);

/** Reads the saved rows defensively: a malformed one is left out. */
export function parseSavedArticles(rows: unknown): SavedArticle[] {
  if (!Array.isArray(rows)) return [];
  return rows.flatMap((row) => {
    if (typeof row?.id !== "string" || typeof row.title !== "string" || !isValidDateKey(row.saved_on)) return [];
    const exercises = (Array.isArray(row.exercises) ? row.exercises : []).flatMap((e: Record<string, unknown> | null) =>
      typeof e?.name === "string"
        ? [{ name: e.name, sets: count(e.sets), rep_min: count(e.rep_min), rep_max: count(e.rep_max) }]
        : [],
    );
    const url = typeof row.url === "string" && row.url.startsWith("https://") ? row.url : null;
    return [{ id: row.id, savedOn: row.saved_on, title: row.title, url, exercises }];
  });
}
