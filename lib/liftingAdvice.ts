// Lifting plan advice from the Raspberry Pi coach (supabase/migrations/20261228000000_lifting_advice.sql),
// shown on the Plan tab: up to three suggested changes to your plan, each with a reason and the
// article it came from. Everything is read defensively and shown as plain text; the only links are
// the ones on the coach's fixed list of sites (allowedLink).
import { allowedLink, lastPickDay } from "./coach";
import { isValidDateKey } from "./dates";

export type AdviceTarget = { name: string; sets: number | null; rep_min: number | null; rep_max: number | null };
/** The publisher the coach gives for an article you uploaded (the same words as on the Pi and in the SQL). */
export const YOUR_UPLOAD = "Your upload";
/** `url` is null for one of your uploads: linkUploads adds the link you saved with it, if any. */
export type AdviceSource = { title: string; source: string; url: string | null };
type Common = { weekday: number | null; logReason: string; articleReason: string; source: AdviceSource };
export type AdviceItem =
  | (Common & { type: "alternative" | "adjustment"; from: AdviceTarget; to: AdviceTarget; basis: "log" | "article" | "muscles" })
  | (Common & { type: "improvement"; from: AdviceTarget | null; tip: string });

const STATES = ["open", "applied", "skipped", "stale"] as const;
/** Where a suggestion stands. "stale": you've changed that exercise since the coach looked. */
export type AdviceState = (typeof STATES)[number];
const ACTIONS = ["apply", "skip", "undo"] as const;
export type AdviceAction = (typeof ACTIONS)[number];

export type LiftingAdvice = {
  forDate: string;
  headline: string;
  planSummary: string;
  // `index` is the suggestion's place in the saved note: it's what the database is told.
  items: { index: number; item: AdviceItem; state: AdviceState }[];
};

export const MAX_ADVICE = 3;

export const isAdviceState = (v: unknown): v is AdviceState => STATES.includes(v as AdviceState);
export const isAdviceAction = (v: unknown): v is AdviceAction => ACTIONS.includes(v as AdviceAction);

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const text = (v: unknown, max: number): string | null =>
  typeof v === "string" && v.trim() && v.length <= max ? v.trim() : null;
const whole = (v: unknown, max: number): number | null | "invalid" =>
  v === null ? null : Number.isInteger(v) && (v as number) >= 1 && (v as number) <= max ? (v as number) : "invalid";

function target(v: unknown): AdviceTarget | null {
  if (!isRecord(v)) return null;
  const name = text(v.name, 80);
  const sets = whole(v.sets, 20);
  const rep_min = whole(v.rep_min, 100);
  const rep_max = whole(v.rep_max, 100);
  if (!name || sets === "invalid" || rep_min === "invalid" || rep_max === "invalid") return null;
  return { name, sets, rep_min, rep_max };
}

function adviceItem(v: unknown): AdviceItem | null {
  if (!isRecord(v) || !isRecord(v.source)) return null;
  const title = text(v.source.title, 200);
  const publisher = text(v.source.source, 60);
  const articleReason = text(v.article_reason, 240);
  // No article, no suggestion.
  const url = v.source.url;
  const upload = publisher === YOUR_UPLOAD && url === null;
  if (!title || !publisher || !articleReason) return null;
  if (!upload && !allowedLink(url)) return null;
  const weekday = whole(v.weekday, 7);
  const common: Common = {
    weekday: weekday === "invalid" ? null : weekday,
    logReason: text(v.log_reason, 200) ?? "",
    articleReason,
    source: { title, source: publisher, url: upload ? null : (url as string) },
  };
  const from = target(v.from);
  if (v.type === "improvement") {
    const tip = text(v.tip, 140);
    return tip ? { ...common, type: "improvement", from, tip } : null;
  }
  const to = target(v.to);
  if ((v.type !== "alternative" && v.type !== "adjustment") || !from || !to) return null;
  if (v.basis !== "log" && v.basis !== "article" && v.basis !== "muscles") return null;
  return { ...common, type: v.type, from, to, basis: v.basis };
}

/** Reads my_lifting_advice's JSON: a malformed suggestion is left out, a malformed note is none at all. */
export function parseLiftingAdvice(raw: unknown): LiftingAdvice | null {
  if (!isRecord(raw) || !isValidDateKey(raw.for_date) || !isRecord(raw.note)) return null;
  const headline = text(raw.note.headline, 80);
  const planSummary = text(raw.note.plan_summary, 400);
  if (!headline || !planSummary || !Array.isArray(raw.note.items)) return null;
  const states = Array.isArray(raw.states) ? raw.states : [];
  const items = raw.note.items.slice(0, MAX_ADVICE).flatMap((v, index) => {
    const item = adviceItem(v);
    const state = states[index];
    return item && isAdviceState(state) ? [{ index, item, state }] : [];
  });
  return { forDate: raw.for_date as string, headline, planSummary, items };
}

/** Adds the link of your own saved article to advice that cites it, found by its title. */
export function linkUploads(advice: LiftingAdvice, articles: { title: string; url: string | null }[]): LiftingAdvice {
  const items = advice.items.map((entry) => {
    const { source } = entry.item;
    if (source.source !== YOUR_UPLOAD) return entry;
    const url = articles.find((a) => a.title === source.title)?.url ?? null;
    return { ...entry, item: { ...entry.item, source: { ...source, url } } };
  });
  return { ...advice, items };
}

/** Where a change's new sets and reps (or new exercise) come from, in a few words. */
export function basisText(basis: "log" | "article" | "muscles"): string {
  if (basis === "log") return "numbers from your log";
  return basis === "article" ? "numbers from the article" : "works the same muscles";
}

/** What the demo account's Plan tab shows instead of real advice (it never gets any): a fixed sample,
 * dated the last advice day before `today`. The links are real articles on the allowlist. */
export function demoAdvice(today: string): LiftingAdvice {
  const lift = (name: string, sets: number, rep_min: number, rep_max: number): AdviceTarget => ({ name, sets, rep_min, rep_max });
  const items: AdviceItem[] = [
    {
      type: "adjustment",
      weekday: 1,
      from: lift("Incline press", 3, 8, 10),
      to: lift("Incline press", 3, 6, 8),
      basis: "log",
      logReason: "Every set reached 10 reps in the last 2 workouts.",
      articleReason: "Explains building a routine around rep ranges that match the weight you can lift.",
      source: {
        title: "How To Build Your Own Workout Routine (Plans & Exercises)",
        source: "Nerd Fitness",
        url: "https://www.nerdfitness.com/blog/how-to-build-your-own-workout-routine/",
      },
    },
    {
      type: "improvement",
      weekday: null,
      from: null,
      tip: "Train legs on a second day",
      logReason: "Your plan has one leg day.",
      articleReason: "An upper / lower split trains each muscle group more than once a week.",
      source: {
        title: "The Best Upper Lower Split Workouts for Mass & Strength",
        source: "Legion",
        url: "https://legionathletics.com/upper-lower-split/",
      },
    },
  ];
  return {
    forDate: lastPickDay(today),
    headline: "Two small changes to consider",
    planSummary: "Three lifting days cover chest, back, legs, shoulders and arms.",
    items: items.map((item, index) => ({ index, item, state: "open" })),
  };
}
