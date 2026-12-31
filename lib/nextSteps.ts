// "What to do next": up to three recommendations worked out from your own log, on the Plan tab and in
// the Coach window. Plain rules, no AI: every step carries the numbers that triggered it, the rule it
// used and the research behind the rule (or says there is none). Pure functions, tested in
// nextSteps.test.ts; the reads are in nextStepsQuery.ts. Why it works this way:
// docs/decisions/0006-explainable-next-steps.md.
import type { IconName } from "@/components/Icon";
import { CARDIO, CARDIO_KINDS, type CardioKind } from "./cardio";
import { weeklyTotals, type WeeklyGoals } from "./cardioGoals";
import { addDays, daysBetween, formatShortDate, formatWeekday, isoWeekday, weekDays } from "./dates";
import { chosenPace, clampPace, goalDirection, recentTrend, type WeighIn } from "./weightPlan";
import type { WorkoutDay } from "./workouts/plan";
import { hasCardio, hasLift, liftName } from "./workouts/weekSetup";

export type NextStepsInput = {
  today: string;
  days: WorkoutDay[];
  exercises: { id: string; weekday: number; name: string; target_sets: number | null; rep_min: number | null; rep_max: number | null }[];
  sets: { date: string; exercise_id: string | null; name: string; weight: number | null; reps: number | null }[];
  cardio: { date: string; kind: string; distance: number | null; distance_unit: string | null }[];
  weighIns: WeighIn[];
  food: { date: string; calories: number; protein: number }[]; // one row per food
  goals: {
    calories: number | null;
    protein: number | null;
    targetWeight: number | null;
    pace: number | null;
    cardio: WeeklyGoals;
    priorityLifts: string[];
  };
};

export type Source = { title: string; url: string };
export type NextStep = {
  id: string;
  icon: IconName;
  action: string; // what to do
  because: string; // the reason, in one sentence
  facts: { label: string; value: string }[]; // the numbers from your log that triggered it
  rule: string; // when this step shows
  source: Source | null; // the research behind it; null = the app's own rule of thumb
  link: { href: string; label: string } | null;
};
export type Check = { label: string; status: "act" | "ok" | "unknown"; line: string };
export type NextSteps = { steps: NextStep[]; checks: Check[] };

export const MAX_STEPS = 3;
/** How far back the sets are read (8 weeks); everything else needs less. */
export const HISTORY_DAYS = 56;

export const SOURCES = {
  consistency: {
    title: "ACSM 2026 guidelines: consistency matters most; train each major muscle group at least twice a week",
    url: "https://acsm.org/resistance-training-guidelines-update-2026/",
  },
  heavier: {
    title: "ACSM position stand (2009): add 2-10% once you can do 1-2 reps more than your target",
    url: "https://pubmed.ncbi.nlm.nih.gov/19204579/",
  },
  sets: {
    title: "ACSM 2026 guidelines: 2-3 sets per exercise for strength",
    url: "https://acsm.org/resistance-training-guidelines-update-2026/",
  },
  protein: {
    title: "Morton 2018, a review of studies: muscle gains level off at about 1.6 g of protein per kg a day",
    url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC5867436/",
  },
  pace: {
    title: "CDC: people who lose 1-2 lb a week are more likely to keep it off",
    url: "https://www.cdc.gov/healthy-weight-growth/losing-weight",
  },
  logging: {
    title: "Burke 2011, a review of studies: people who track food lose more weight (consistent, but weak evidence)",
    url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC3268700",
  },
} satisfies Record<string, Source>;

type Result = { check: Check; step: NextStep | null };
const ok = (label: string, line: string): Result => ({ check: { label, status: "ok", line }, step: null });
const unknown = (label: string, line: string): Result => ({ check: { label, status: "unknown", line }, step: null });
const act = (label: string, step: NextStep): Result => ({ check: { label, status: "act", line: step.action }, step });

const average = (values: number[]) => values.reduce((sum, v) => sum + v, 0) / values.length;
const tenth = (n: number) => Math.round(n * 10) / 10;
const whole = (n: number) => Math.round(n).toLocaleString("en-US");
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** The first day anything was logged (in what was read), so a new account isn't marked down for weeks before it began. */
function firstLogged(input: NextStepsInput): string | null {
  const dates = [...input.sets, ...input.cardio, ...input.weighIns, ...input.food].map((row) => row.date);
  return dates.length ? dates.reduce((min, d) => (d < min ? d : min)) : null;
}

// ---------------------------------------------------------------- lifting days

const DAYS_LABEL = "Lifting days";
const GAP_DAYS = 14;

function liftingDays(input: NextStepsInput): Result {
  const { today, days } = input;
  const planned = days.filter((d) => hasLift(d.kind));
  if (planned.length === 0) return unknown(DAYS_LABEL, "No lifting days in your week yet.");
  const first = firstLogged(input);
  const windowStart = addDays(today, -28);
  const start = first && first > windowStart ? first : windowStart;
  const length = first ? daysBetween(start, today) : 0; // full days, today not counted
  if (length < 7) return unknown(DAYS_LABEL, "Needs a week of logging first.");

  const dates = Array.from({ length }, (_, i) => addDays(start, i));
  const plannedCount = dates.filter((d) => planned.some((p) => p.weekday === isoWeekday(d))).length;
  const allDone = [...new Set(input.sets.map((s) => s.date))].filter((d) => d <= today).sort();
  const done = allDone.filter((d) => d >= start && d < today).length;
  const last = allDone.at(-1) ?? null;
  const summary = `${done} workouts logged, ${plannedCount} planned, in ${length} days`;
  const gap = last ? daysBetween(last, today) : null;
  const longGap = gap === null ? length >= GAP_DAYS : gap >= GAP_DAYS;
  if (!longGap && done >= plannedCount * 0.6) return ok(DAYS_LABEL, `On track: ${summary}.`);

  const facts = [
    { label: "Workouts logged", value: `${done} in the last ${length} days` },
    { label: "Lifting days planned", value: `${plannedCount} (using today's plan)` },
    { label: "Last workout", value: last ? formatShortDate(last) : `none in ${HISTORY_DAYS} days` },
  ];
  const rule = `Shows when you've logged under 60% of your planned lifting days in the last 4 weeks, or none for ${GAP_DAYS} days. A workout on any day counts.`;
  const perWeek = (done / length) * 7;
  const fewer = Math.max(2, Math.ceil(perWeek));
  if (!longGap && fewer < planned.length) {
    return act(DAYS_LABEL, {
      id: "fewer-lift-days",
      icon: "plan",
      action: `Plan ${fewer} lifting days a week instead of ${planned.length}`,
      because: `You're averaging ${tenth(perWeek)} a week. A plan you finish beats a bigger one you don't.`,
      facts,
      rule,
      source: SOURCES.consistency,
      link: { href: `/plan?date=${today}#your-week`, label: "Open Your week" },
    });
  }
  const next = Array.from({ length: 8 }, (_, i) => addDays(today, i)).find(
    (d) => !allDone.includes(d) && planned.some((p) => p.weekday === isoWeekday(d)),
  );
  const nextDay = next && planned.find((p) => p.weekday === isoWeekday(next));
  return act(DAYS_LABEL, {
    id: "next-lift-day",
    icon: "fitness",
    action: next && nextDay ? `Lift ${next === today ? "today" : `on ${formatWeekday(next)}`}: ${liftName(nextDay.title)}` : "Do your next lifting day",
    because: longGap ? `No lifting logged in the last ${gap ?? length} days.` : `You've done ${done} of ${plannedCount} planned lifting days.`,
    facts,
    rule,
    source: SOURCES.consistency,
    link: next ? { href: `/workouts?date=${next}`, label: "Open the workout" } : null,
  });
}

// ---------------------------------------------------------------- lifts

const LIFTS_LABEL = "Lifts";
const RECENT_DAYS = 21;
type DoneSet = { date: string; weight: number; reps: number };
type Workout = { date: string; sets: DoneSet[] };
type Exercise = NextStepsInput["exercises"][number];

function workoutsFor(exercise: Exercise, sets: NextStepsInput["sets"]): Workout[] {
  const byDate = new Map<string, DoneSet[]>();
  for (const s of sets) {
    const mine = s.exercise_id === exercise.id || (s.exercise_id === null && s.name.trim().toLowerCase() === exercise.name.trim().toLowerCase());
    if (!mine || !s.weight || !s.reps) continue;
    byDate.set(s.date, [...(byDate.get(s.date) ?? []), { date: s.date, weight: s.weight, reps: s.reps }]);
  }
  return [...byDate].map(([date, list]) => ({ date, sets: list })).sort((a, b) => a.date.localeCompare(b.date));
}

const topWeight = (w: Workout) => Math.max(...w.sets.map((s) => s.weight));
/** "165 lb × 8, 8, 8", or each set with its weight when they differ. */
function setsText({ sets }: Workout): string {
  const same = sets.every((s) => s.weight === sets[0].weight);
  return same ? `${sets[0].weight} lb × ${sets.map((s) => s.reps).join(", ")}` : sets.map((s) => `${s.weight} × ${s.reps}`).join(", ");
}

/** Did every planned set reach the top of the rep range, in both of the last two workouts? */
function readyForMore(exercise: Exercise, workouts: Workout[]): boolean {
  const lastTwo = workouts.slice(-2);
  const top = exercise.rep_max;
  if (top === null || lastTwo.length < 2 || topWeight(lastTwo[1]) < topWeight(lastTwo[0])) return false;
  return lastTwo.every((w) => w.sets.length >= (exercise.target_sets ?? 1) && w.sets.every((s) => s.reps >= top));
}

/** The next weight up: 2.5 lb under 50, 10 from 250, else 5 (within the 2-10% range, except for very light weights). */
export function nextWeight(weight: number): number {
  return weight + (weight < 50 ? 2.5 : weight >= 250 ? 10 : 5);
}

// Epley's formula turns a set into one number (an estimated one-rep max), so more reps at the
// same weight counts as progress.
const strength = (s: DoneSet) => s.weight * (1 + s.reps / 30);

/** The best set of each week that had one, oldest first. */
function weeklyBests(workouts: Workout[]): DoneSet[] {
  const best = new Map<string, DoneSet>();
  for (const s of workouts.flatMap((w) => w.sets)) {
    const week = weekDays(s.date)[0];
    const now = best.get(week);
    if (!now || strength(s) > strength(now)) best.set(week, s);
  }
  return [...best].sort(([a], [b]) => a.localeCompare(b)).map(([, s]) => s);
}

function lifts(input: NextStepsInput): Result {
  const { today, goals } = input;
  const liftWeekdays = new Set(input.days.filter((d) => hasLift(d.kind)).map((d) => d.weekday));
  const priority = goals.priorityLifts.map((n) => n.toLowerCase());
  const rank = (e: Exercise) => (priority.includes(e.name.trim().toLowerCase()) ? 0 : 1);
  const recent = input.exercises
    .filter((e) => liftWeekdays.has(e.weekday))
    .map((exercise) => ({ exercise, workouts: workoutsFor(exercise, input.sets) }))
    .filter(({ workouts }) => workouts.length >= 2 && daysBetween(workouts.at(-1)!.date, today) <= RECENT_DAYS)
    .sort((a, b) => rank(a.exercise) - rank(b.exercise)); // priority lifts first
  if (recent.length === 0) return unknown(LIFTS_LABEL, "Needs 2 workouts of the same exercise, the latest within 3 weeks.");

  const ready = recent.filter(({ exercise, workouts }) => readyForMore(exercise, workouts));
  if (ready.length > 0) {
    const [{ exercise, workouts }, ...others] = ready;
    const from = topWeight(workouts.at(-1)!);
    const facts = workouts.slice(-2).map((w) => ({ label: formatShortDate(w.date), value: setsText(w) }));
    facts.push({ label: "Top of your rep range", value: `${exercise.rep_max} reps` });
    if (others.length) facts.push({ label: "Also ready for more", value: others.map((o) => o.exercise.name).join(", ") });
    return act(LIFTS_LABEL, {
      id: "add-weight",
      icon: "fitness",
      action: `${exercise.name}: try ${nextWeight(from)} lb next time`,
      because: `Every set reached ${exercise.rep_max} reps or more in your last 2 workouts at ${from} lb.`,
      facts,
      rule: "Shows when every set reaches the top of your rep range in 2 workouts in a row. Priority lifts come first.",
      source: SOURCES.heavier,
      link: { href: `/workouts/plan?date=${today}`, label: "See your plan" },
    });
  }

  const stuck = recent
    .map((r) => ({ ...r, bests: weeklyBests(r.workouts).slice(-3) }))
    .find(({ bests }) => bests.length === 3 && Math.max(strength(bests[1]), strength(bests[2])) <= strength(bests[0]));
  if (stuck) {
    const { exercise, bests } = stuck;
    const addSet = exercise.target_sets !== null && exercise.target_sets < 3;
    return act(LIFTS_LABEL, {
      id: "stuck-lift",
      icon: "fitness",
      action: addSet ? `${exercise.name}: go from ${plural(exercise.target_sets!, "set")} to ${exercise.target_sets! + 1}` : `${exercise.name}: same weight, one more rep per set`,
      because: "Your best set hasn't improved in your last 3 weeks of doing it.",
      facts: bests.map((s) => ({ label: formatShortDate(s.date), value: `best set ${s.weight} lb × ${s.reps}` })),
      rule: "Shows when neither of your last 2 logged weeks beat the week before them, counting both weight and reps (Epley's one-rep-max formula).",
      source: addSet ? SOURCES.sets : null,
      link: { href: `/workouts/plan?date=${today}`, label: "See your plan" },
    });
  }
  return ok(LIFTS_LABEL, `No changes needed: ${plural(recent.length, "exercise")} checked.`);
}

// ---------------------------------------------------------------- food

type FoodDays = { days: { calories: number; protein: number }[]; logged: number };

/** The last 14 full days with food logged. A day under half your calorie goal looks half-logged, so it's left out of averages. */
function foodDays(input: NextStepsInput): FoodDays {
  const totals = new Map<string, { calories: number; protein: number }>();
  for (const f of input.food) {
    if (f.date >= input.today || f.date < addDays(input.today, -14)) continue;
    const day = totals.get(f.date) ?? { calories: 0, protein: 0 };
    totals.set(f.date, { calories: day.calories + f.calories, protein: day.protein + f.protein });
  }
  const goal = input.goals.calories;
  const days = [...totals.values()].filter((d) => goal === null || d.calories >= goal / 2);
  return { days, logged: totals.size };
}

const HALF_LOGGED = "Days under half your calorie goal look half-logged, so they're left out.";
const PROTEIN_LABEL = "Protein";
const MIN_FOOD_DAYS = 5;

function protein(input: NextStepsInput): Result {
  const goal = input.goals.protein;
  if (goal === null) return unknown(PROTEIN_LABEL, "No protein goal set.");
  const { days } = foodDays(input);
  if (days.length < MIN_FOOD_DAYS) return unknown(PROTEIN_LABEL, `Needs ${MIN_FOOD_DAYS} full days of food in 2 weeks; you have ${days.length}.`);
  const avg = average(days.map((d) => d.protein));
  const summary = `averaging ${whole(avg)} g of your ${whole(goal)} g goal`;
  if (avg >= goal * 0.9) return ok(PROTEIN_LABEL, `On track: ${summary}.`);
  const pounds = input.weighIns.at(-1)?.pounds ?? null;
  const enough = pounds === null ? null : pounds * 0.4536 * 1.6;
  if (enough !== null && avg >= enough) {
    return ok(PROTEIN_LABEL, `Under your goal, but past the ${whole(enough)} g where research sees muscle gains level off (${summary}).`);
  }
  // Up to the goal or to the research level, whichever is closer.
  const target = enough === null ? goal : Math.min(goal, enough);
  const facts = [
    { label: "Your average", value: `${whole(avg)} g a day, over ${plural(days.length, "day")}` },
    { label: "Your goal", value: `${whole(goal)} g` },
  ];
  if (enough !== null) facts.push({ label: "1.6 g per kg at your weight", value: `${whole(enough)} g` });
  return act(PROTEIN_LABEL, {
    id: "protein",
    icon: "food",
    action: `Eat about ${whole(Math.max(5, Math.ceil((target - avg) / 5) * 5))} g more protein a day`,
    because: `You're ${summary}.`,
    facts,
    rule: `Shows when your 2-week average is under 90% of your goal and under 1.6 g per kg of body weight. ${HALF_LOGGED}`,
    source: SOURCES.protein,
    link: { href: `/food?date=${input.today}`, label: "Open Nutrition" },
  });
}

// ---------------------------------------------------------------- weight

const WEIGHT_LABEL = "Weight";
const signed = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n)}`;

function weight(input: NextStepsInput): Result {
  const { today, goals } = input;
  if (goals.targetWeight === null) return unknown(WEIGHT_LABEL, "No target weight set.");
  const logs = input.weighIns.filter((w) => w.date <= today && w.date >= addDays(today, -28));
  const latest = input.weighIns.at(-1) ?? null;
  const since = latest ? daysBetween(latest.date, today) : null;
  if (since === null || since > 10) {
    return act(WEIGHT_LABEL, {
      id: "weigh-in",
      icon: "weight",
      action: "Weigh in this week",
      because: since === null ? "There's no recent weigh-in, so your trend can't be checked." : `Your last weigh-in was ${since} days ago, so your trend can't be checked.`,
      facts: [
        { label: "Last weigh-in", value: latest ? formatShortDate(latest.date) : `none in ${HISTORY_DAYS} days` },
        { label: "Target", value: `${goals.targetWeight} lb` },
      ],
      rule: "Shows when you have a target weight and no weigh-in for more than 10 days.",
      source: SOURCES.logging,
      link: { href: `/weight?date=${today}`, label: "Open Weight" },
    });
  }
  const direction = goalDirection(latest!.pounds, goals.targetWeight);
  if (direction === "done") return ok(WEIGHT_LABEL, "You're at your target.");
  const trend = recentTrend(logs);
  if (trend === null || logs.length < 4 || daysBetween(logs[0].date, logs.at(-1)!.date) < 14) {
    return unknown(WEIGHT_LABEL, `Needs 4 weigh-ins over 2 weeks; you have ${logs.length} in 4 weeks.`);
  }
  const pace = clampPace(chosenPace(goals.pace), direction);
  const toward = direction === "lose" ? -trend : trend;
  const planned = direction === "lose" ? -pace : pace;
  const summary = `${signed(trend)} lb a week against a planned ${signed(planned)}`;
  const facts = [
    { label: "Your trend", value: `${signed(trend)} lb a week, from ${logs.length} weigh-ins` },
    { label: "Your planned pace", value: `${signed(planned)} lb a week` },
  ];
  const base = { icon: "weight" as const, link: { href: "/settings#goals", label: "Open your goals" } };

  if (direction === "lose" && toward > Math.max(1.5 * pace, 2)) {
    return act(WEIGHT_LABEL, {
      ...base,
      id: "losing-fast",
      action: "Slow your weight loss: eat up to your calorie goal",
      because: `You're losing faster than you planned (${summary}). If you didn't mean to, check in with a doctor.`,
      facts,
      rule: "Shows when you're losing more than 2 lb a week and more than 1.5 times your planned pace.",
      source: SOURCES.pace,
    });
  }
  if (toward >= pace * 0.5) return ok(WEIGHT_LABEL, `On track: ${summary}.`);

  const food = foodDays(input);
  const rule = `Shows when your 4-week trend is under half your planned pace. What it suggests depends on your last 2 weeks of food. ${HALF_LOGGED}`;
  if (food.days.length < 7 || goals.calories === null) {
    return act(WEIGHT_LABEL, {
      ...base,
      id: "log-food",
      icon: "food",
      action: goals.calories === null ? "Set a calorie goal" : "Log all your food for the next 7 days",
      because: `Your weight is behind plan (${summary}), and there isn't enough food data to say why.`,
      facts: [...facts, { label: "Full days of food", value: `${food.days.length} of the last 14` }],
      rule,
      source: SOURCES.logging,
      link: goals.calories === null ? base.link : { href: `/food?date=${today}`, label: "Open Nutrition" },
    });
  }
  const avg = average(food.days.map((d) => d.calories));
  facts.push(
    { label: "Your average calories", value: `${whole(avg)}, over ${plural(food.days.length, "day")}` },
    { label: "Your calorie goal", value: whole(goals.calories) },
  );
  const offGoal = direction === "lose" ? avg > goals.calories * 1.05 : avg < goals.calories * 0.95;
  return act(WEIGHT_LABEL, {
    ...base,
    id: offGoal ? "calories" : "check-goals",
    action: offGoal ? `Bring calories back to your ${whole(goals.calories)} goal` : "Review your calorie goal and weekly pace",
    because: offGoal
      ? `You're averaging ${whole(avg)}, and your weight is behind plan (${summary}).`
      : `You're eating about what you planned, but your weight isn't following (${summary}). The two goals may not match.`,
    facts,
    rule,
    source: offGoal ? SOURCES.pace : null,
  });
}

// ---------------------------------------------------------------- cardio

const CARDIO_LABEL = "Cardio";
const DOING: Record<CardioKind, string> = { run: "running", cycle: "cycling", swim: "swimming", walk: "walking" };

function cardio(input: NextStepsInput): Result {
  const { today, goals, days } = input;
  const withGoal = CARDIO_KINDS.filter((k) => (goals.cardio[k] ?? 0) > 0);
  if (withGoal.length === 0) return unknown(CARDIO_LABEL, "No weekly cardio goals set.");
  const first = firstLogged(input);
  const monday = weekDays(today)[0];
  // The last 4 full weeks, not counting weeks before you started logging.
  const weeks = [4, 3, 2, 1].map((n) => addDays(monday, -7 * n)).filter((start) => first !== null && start >= weekDays(first)[0]);
  if (weeks.length < 2) return unknown(CARDIO_LABEL, "Needs 2 full weeks of logging first.");

  const totals = weeks.map((start) => weeklyTotals(input.cardio.filter((c) => c.date >= start && c.date <= addDays(start, 6))));
  // Only what you actually do: planned in your week, or logged lately. If that's nothing, every goal counts.
  const mine = withGoal.filter((k) => days.some((d) => hasCardio(d.kind) && d.cardio_plan_kind === k) || totals.some((t) => t[k] > 0));
  const [worst] = (mine.length ? mine : withGoal)
    .map((kind) => ({ kind, avg: average(totals.map((t) => t[kind])), goal: goals.cardio[kind]! }))
    .sort((a, b) => a.avg / a.goal - b.avg / b.goal);
  const { kind, avg, goal } = worst;
  const unit = CARDIO[kind].unit === "mi" ? "miles" : "yards";
  const step = unit === "miles" ? 0.5 : 50;
  const summary = `${DOING[kind]} averages ${tenth(avg)} of ${goal} ${unit} a week`;
  if (avg >= goal * 0.7) return ok(CARDIO_LABEL, `On track: ${summary}.`);
  const target = Math.min(goal, Math.ceil((avg + goal) / 2 / step) * step); // halfway from here to the goal
  return act(CARDIO_LABEL, {
    id: "cardio",
    icon: kind,
    action: `Aim for ${target} ${unit} of ${DOING[kind]} this week`,
    because: `Your ${summary}. This is a step toward your goal, not all of it at once.`,
    facts: [
      ...weeks.map((start, i) => ({ label: `Week of ${formatShortDate(start).replace(/^\w+, /, "")}`, value: `${totals[i][kind]} ${unit}` })),
      { label: "Your weekly goal", value: `${goal} ${unit}` },
    ],
    rule: "Shows when your average over the last 4 full weeks is under 70% of a weekly goal. It picks the goal you're furthest from and aims halfway.",
    source: null,
    link: { href: `/workouts?date=${today}`, label: "Open Fitness" },
  });
}

/** Up to three steps, the most important first, and a line on everything that was checked. */
export function nextSteps(input: NextStepsInput): NextSteps {
  // Showing up comes first, then the weight goal, then training details. A lift isn't tuned while you're away from lifting.
  const attendance = liftingDays(input);
  const away = attendance.step?.id === "next-lift-day";
  const training = lifts(input);
  const results = [
    attendance,
    weight(input),
    away && training.step ? unknown(LIFTS_LABEL, "Waiting until you're lifting regularly again.") : training,
    protein(input),
    cardio(input),
  ];
  const steps = results.flatMap((r) => (r.step ? [r.step] : [])).slice(0, MAX_STEPS);
  return { steps, checks: results.map((r) => r.check) };
}
