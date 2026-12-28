// Choosing which weekdays are lifting or cardio days, and which cardio ("Your week" on the Plan
// tab). Every day, Monday to Sunday, can be lift, cardio, both, or rest (a planned rest day).
// Each weekday row in workout_days keeps its exercises even when you switch it to cardio
// or rest, so switching it back to lifting brings them back.

import { REST_DAY_TITLE, type DayKind } from "./defaults";

export const DAY_KINDS: DayKind[] = ["lift", "cardio", "both", "rest"];
export const KIND_ICON: Record<DayKind, string> = { lift: "🏋️", cardio: "🏃", both: "🏋️🏃", rest: "🧘" };
export const KIND_NAME: Record<DayKind, string> = {
  lift: "Lifting",
  cardio: "Cardio",
  both: "Lifting and cardio",
  rest: "Rest",
};

/** Does this day have lifting (a lifting day, or one with both)? */
export const hasLift = (kind: DayKind): boolean => kind === "lift" || kind === "both";
/** Does this day have cardio (a cardio day, or one with both)? */
export const hasCardio = (kind: DayKind): boolean => kind === "cardio" || kind === "both";

/** The kind for a day from its two switches in "Your week". */
export function kindFrom(lift: boolean, cardio: boolean): DayKind {
  return lift && cardio ? "both" : lift ? "lift" : cardio ? "cardio" : "rest";
}

// Titles that only describe a kind of day (not a real lifting day's name like "Legs").
const GENERIC_TITLES = new Set(["Cardio", "Rest Day", REST_DAY_TITLE, "Lifting"]);

/** A lifting day's name: yours ("Legs"), or "Lifting" if it hasn't been named. */
export function liftName(title: string): string {
  return GENERIC_TITLES.has(title) ? "Lifting" : title;
}

/**
 * The heading for a day: cardio and rest always use their own names; lifting days use
 * yours, with "+ Cardio" on a day that has both ("Legs + Cardio").
 */
export function dayTitle(day: { kind: DayKind; title: string }): string {
  if (day.kind === "rest") return REST_DAY_TITLE;
  if (day.kind === "cardio") return "Cardio";
  return day.kind === "both" ? `${liftName(day.title)} + Cardio` : liftName(day.title);
}

/**
 * The title to save when a day changes kind. A day becoming a lifting day gets "Lifting"
 * unless it already has a lifting name. Otherwise the old title is kept, so a lifting
 * day switched to cardio and back is still called "Legs".
 */
export function titleAfterChange(kind: DayKind, currentTitle: string): string {
  if (hasLift(kind) && GENERIC_TITLES.has(currentTitle)) return "Lifting";
  return currentTitle;
}

export const MAX_DAY_NAME_LENGTH = 40;

/**
 * Checks the name you type for a lifting day ("Legs", "Push day"...): extra spaces are
 * tidied up, and a blank name becomes "Lifting". Too long gives null.
 */
export function parseDayName(raw: unknown): string | null {
  const name = (typeof raw === "string" ? raw : "").replace(/\s+/g, " ").trim();
  if (name.length > MAX_DAY_NAME_LENGTH) return null;
  return name === "" ? "Lifting" : name;
}

/** What to show in the name box: a lifting day's own name, or empty for a generic one. */
export function editableDayName(title: string): string {
  return GENERIC_TITLES.has(title) ? "" : title;
}

/** True for a week that hasn't been planned yet: no lifting or cardio days at all. */
export function isBlankWeek(days: { kind: DayKind }[]): boolean {
  return days.every((day) => day.kind === "rest");
}

/** The days you plan in "Your week": Monday (1) to Sunday (7). */
export const PLANNABLE_WEEKDAYS = [1, 2, 3, 4, 5, 6, 7];

/** The cardio you can plan a day for, in the order "Your week" lists them. */
export const PLAN_CARDIO = ["cycle", "run", "swim"] as const;
export type PlanCardio = (typeof PLAN_CARDIO)[number];

/** One day in "Your week": its kind, and on a cardio day which cardio (null = not chosen yet). */
export type DayPlan = { kind: DayKind; cardio: PlanCardio | null };

/** Reads a saved or sent cardio choice: cycle, run or swim, else null. */
export function planCardio(value: unknown): PlanCardio | null {
  return (PLAN_CARDIO as readonly unknown[]).includes(value) ? (value as PlanCardio) : null;
}

/** A day as "Your week" shows it. A day without cardio never carries a cardio choice. */
export function dayPlan(kind: DayKind, cardio: unknown): DayPlan {
  return { kind, cardio: hasCardio(kind) ? planCardio(cardio) : null };
}

/**
 * Checks the week sent by the browser: Monday to Sunday (1-7), each with a kind (lift, cardio,
 * both, or rest) and, for a cardio day, which cardio (cycle, run or swim; it may be missing on a
 * day planned before there was a choice).
 */
export function parseWeekPlan(raw: unknown): Map<number, DayPlan> | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
  const week = new Map<number, DayPlan>();
  for (const weekday of PLANNABLE_WEEKDAYS) {
    const day = (raw as Record<string, unknown>)[String(weekday)];
    if (typeof day !== "object" || day === null) return null;
    const { kind, cardio } = day as Record<string, unknown>;
    if (typeof kind !== "string" || !DAY_KINDS.includes(kind as DayKind)) return null;
    if (cardio !== null && cardio !== undefined && planCardio(cardio) === null) return null;
    week.set(weekday, dayPlan(kind as DayKind, cardio));
  }
  return week;
}

/** The one short word the week calendar shows under a day: lift, cycle, run, swim, cardio, both or rest. */
export function kindWord(kind: DayKind, cardio: unknown): string {
  if (kind === "both") return "both";
  if (kind === "cardio") return planCardio(cardio) ?? "cardio";
  return kind;
}

/** Tapping a day in the Lift row turns lifting on or off for that day; its cardio stays as it is. */
export function toggleLift(week: DayPlan[], index: number): DayPlan[] {
  return week.map((day, i) => (i === index ? dayPlan(kindFrom(!hasLift(day.kind), hasCardio(day.kind)), day.cardio) : day));
}

/**
 * Tapping a day in the Cycle, Run or Swim row: a day has at most one cardio, so tapping another
 * row switches to it, and tapping the one that's on turns cardio off. Lifting stays as it is.
 */
export function toggleCardio(week: DayPlan[], index: number, cardio: PlanCardio): DayPlan[] {
  return week.map((day, i) => {
    if (i !== index) return day;
    const off = hasCardio(day.kind) && day.cardio === cardio;
    return dayPlan(kindFrom(hasLift(day.kind), !off), off ? null : cardio);
  });
}
