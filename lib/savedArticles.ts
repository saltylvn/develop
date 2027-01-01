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
const MAX_FOUND = 40;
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
  /^(?:sets?|reps?|rest|do|perform|complete|aim|try|start|shoot|begin|work|repeat|use|then|and|for|with|after|before|if|when|i|i'd|you|your|we|it|this|that|these|those|the|a|an|in|on|at|to|of|most|beginners?|advanced|total|up|about|around|how|why|what|directions?|instructions?|equipment|advertisement|ad|form|tips?|benefits?|muscles?|exercises?|workout|related|read|watch|shop|save|share|prescription|volume|duration|time|week|day|round|step|superset|circuit|(?:mon|tues|wednes|thurs|fri|satur|sun)day)\b/i;

// Labels that are only a label on their own ("Tempo: slow"), but can start a name ("Tempo squat").
const LABEL =
  /^(?:tempo|notes?|(?:pro|key|coach(?:'s|’s)?|form|quick)? ?(?:tips?|cues?|points?)|purpose|goal|focus|bonus|target|warm-?\s?up|cool-?\s?down|modifications?|options?|progression|variations?|make it (?:easier|harder))$/i;
// The top of a log sheet: "SET 1  SET 2  SET 3".
const LOG_SHEET = /\bset\s*\d\b.*\bset\s*\d\b|\bset\s*1\s*$/i;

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
  if (!/^(?:\d-)?[A-Za-z]/.test(name) || /[.!?]|\breps?\b/i.test(name) || NOT_A_NAME.test(name) || LABEL.test(name)) return null;
  return name;
}

// "Goblet Squat: Stand with your feet…": a name, then how to do it, with the sets further on.
const LEAD = /^([^:\t]{3,60}):\s+(?=[A-Z])/;
// "That's 1 rep. Do 10 to 12." with no sets (a superset gives them once, for the pair).
const REPS_ONLY = new RegExp(String.raw`\bdo\s+${RANGE}(?:\s+total)?(?:\s+reps?)?(?:\s+(?:per|each|on each)\s+\w+)?\s*[.;,]`, "i");
// "Superset 1 (3 sets)": the sets for the exercises it joins, printed beside them.
const SUPERSET_SETS = /^superset\b[^.]{0,20}?\((\d{1,2})\s+sets?\)/i;
const LEAD_LASTS = 12; // lines a name waits for its sets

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

/** Where each exercise sits in the text: its name and its first and last line (from 0). */
type Section = { name: string; first: number; last: number };

function scan(lines: string[]): { found: ArticleExercise[]; sections: Section[] } {
  const found: ArticleExercise[] = [];
  const sections: Section[] = [];
  const seen = new Set<string>();
  let heading: { name: string; at: number } | null = null; // the last short line that could be a name
  let lead: { name: string; at: number; reps: RegExpExecArray | null; last: number } | null = null; // "Name: how to do it…"
  let noSets: { exercise: ArticleExercise; at: number }[] = []; // waiting for a superset to say how many
  const add = (exercise: ArticleExercise, first: number, last: number) => {
    if (exercise.sets === null && exercise.rep_min === null) return;
    sections.push({ name: exercise.name, first, last }); // a repeat too (the same exercise in week 2)
    const key = exercise.name.toLowerCase();
    if (seen.has(key) || found.length >= MAX_FOUND) return;
    seen.add(key);
    found.push(exercise);
    if (exercise.sets === null) noSets.push({ exercise, at: last });
  };
  // A name whose sets never came keeps the reps it gave.
  const endLead = () => {
    if (lead?.reps) add({ name: lead.name, ...counts("", lead.reps[1], lead.reps[2], undefined) }, lead.at, lead.last);
    lead = null;
  };

  lines.forEach((raw, at) => {
    const line = raw.replace(/\u00a0/g, " ").trimEnd();
    if (!line.trim() || LOG_SHEET.test(line)) return;
    const row = tableRow(line);
    if (row) return add(row, at, at);

    const superset = SUPERSET_SETS.exec(line);
    if (superset) {
      if (lead && !lead.reps) add({ name: lead.name, ...counts(superset[1], undefined, undefined, undefined) }, lead.at, lead.at);
      endLead();
      for (const { exercise, at: where } of noSets) if (at - where <= LEAD_LASTS) exercise.sets = between(Number(superset[1]), 20);
      noSets = [];
      return;
    }

    const named = LEAD.exec(line);
    const leadName = named && asName(named[1]);
    if (leadName) {
      endLead();
      lead = { name: leadName, at, reps: null, last: at };
    } else if (lead && at - lead.at > LEAD_LASTS) endLead();

    const match = SETS_OF.exec(line) ?? TIMES.exec(line) ?? LABELLED.exec(line);
    if (lead) {
      // "Do 4 to 6 reps per side. Do 4 sets.": the reps can come before the sets.
      if (!lead.reps && (lead.reps = REPS_ONLY.exec(line))) lead.last = at;
      if (match) {
        const size = match[2]
          ? counts(match[1], match[2], match[3], match[4])
          : counts(match[1], lead.reps?.[1], lead.reps?.[2], undefined);
        add({ name: lead.name, ...size }, lead.at, at);
        lead = null;
        heading = null;
      }
      if (match || leadName) return;
    }
    if (!match) {
      // A sentence isn't a heading, and neither are words that start small ("per side").
      const name = /[.!?]\s*$/.test(line) ? null : asName(line);
      if (name && !/^[a-z]/.test(name)) heading = { name, at };
      return;
    }
    const before = line.slice(0, match.index);
    const inline = asName(before);
    // Words before the numbers that aren't a name mean a sentence. It still counts when it's short
    // ("Do 3 sets of 10 reps", "Sets and reps: 3 x 10") and sits under a heading.
    const name = inline ?? (before.trim().split(/\s+/).length <= 4 ? heading?.name : null);
    if (name) add({ name, ...counts(match[1], match[2], match[3], match[4]) }, inline || !heading ? at : heading.at, at);
    if (!inline) heading = null; // one set of numbers per heading
  });
  endLead();
  return { found, sections };
}

/**
 * The exercises in an article, in order, each once. An exercise's name is on the same line as its
 * sets ("Bench press: 3 x 8-10"), or the heading above them ("1. Bench Press", then "Sets and reps:
 * 3 sets of 8 to 10"), or it starts the paragraph that ends with them ("Goblet Squat: Stand tall…
 * Do 3 sets of 10."), the way magazines write it. Numbers with no name nearby are left out, not guessed.
 */
export function findExercises(text: string): ArticleExercise[] {
  return scan(text.split(/\r?\n/)).found;
}

/** The article's text without one exercise: everywhere it's named with its sets, and its how-to between. */
export function withoutExercise(text: string, name: string): string {
  const lines = text.split(/\r?\n/);
  const gone = new Set<number>();
  for (const section of scan(lines).sections) {
    if (section.name.toLowerCase() === name.toLowerCase()) for (let i = section.first; i <= section.last; i++) gone.add(i);
  }
  return lines.filter((_, i) => !gone.has(i)).join("\n").replace(/\n{3,}/g, "\n\n").trim();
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
  if (!text) return { ok: false, message: "Paste the article's text, or choose a PDF." };
  if (text.length > MAX_BODY) return { ok: false, message: `That's too long: save up to ${MAX_BODY.toLocaleString("en-US")} characters.` };
  const skipped = new Set(Array.isArray(skip) ? skip : []);
  return {
    ok: true,
    article: { title: cleanTitle, url: link || null, body: text, exercises: findExercises(text).filter((_, i) => !skipped.has(i)) },
  };
}

// --- Reading what was saved --------------------------------------------------------------------

const count = (v: unknown): number | null => (Number.isInteger(v) ? (v as number) : null);

/** An article's saved exercise list. */
export function parseExercises(list: unknown): ArticleExercise[] {
  return (Array.isArray(list) ? list : []).flatMap((e: Record<string, unknown> | null) =>
    typeof e?.name === "string" ? [{ name: e.name, sets: count(e.sets), rep_min: count(e.rep_min), rep_max: count(e.rep_max) }] : [],
  );
}

/** Reads the saved rows defensively: a malformed one is left out. */
export function parseSavedArticles(rows: unknown): SavedArticle[] {
  if (!Array.isArray(rows)) return [];
  return rows.flatMap((row) => {
    if (typeof row?.id !== "string" || typeof row.title !== "string" || !isValidDateKey(row.saved_on)) return [];
    const url = typeof row.url === "string" && row.url.startsWith("https://") ? row.url : null;
    return [{ id: row.id, savedOn: row.saved_on, title: row.title, url, exercises: parseExercises(row.exercises) }];
  });
}
