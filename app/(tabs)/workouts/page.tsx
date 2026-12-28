import { Fragment } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import FitnessHeader from "@/components/FitnessHeader";
import GymBarcodeCard from "@/components/GymBarcodeCard";
import GoToToday from "@/components/GoToToday";
import LogExercise from "@/components/LogExercise";
import PlannedCardio from "@/components/PlannedCardio";
import PlannedRest from "@/components/PlannedRest";
import PriorityLifts from "@/components/PriorityLifts";
import SunshineLog from "@/components/SunshineLog";
import { Panel } from "@/components/ui";
import WeeklyCardioGoals from "@/components/WeeklyCardioGoals";
import { currentUserId } from "@/lib/actionResult";
import { completingLog } from "@/lib/cardioPlan";
import { restPlanDone } from "@/lib/restPlan";
import { isValidDateKey } from "@/lib/dates";
import { gymBarcodeSvg } from "@/lib/gymBarcodeSvg";
import { createClient } from "@/lib/supabase/server";
import { connectorAfter, exerciseDone, formatRest, formatSetsReps, nextExerciseId, weekPlanPath } from "@/lib/workouts/plan";
import { latestSets } from "@/lib/workouts/history";
import { defaultRepsFor, defaultSecondsFor, defaultWeightFor, isTimed } from "@/lib/workouts/logging";
import { hasCardio, isBlankWeek, liftName } from "@/lib/workouts/weekSetup";
import { loadFitnessPage } from "@/lib/workouts/queries";

export default async function WorkoutsPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const { date } = await searchParams;
  // No date in the address? Let the phone work out "today" and jump there.
  if (!date || !isValidDateKey(date)) return <GoToToday to="/workouts" />;

  const supabase = await createClient();
  const userId = await currentUserId(supabase);
  if (!userId) redirect("/login");

  // Everything this page reads, in two rounds (see loadFitnessPage).
  // (Don't put key={date} on the cards below: switching days then left stale copies on screen.)
  const { days, doneDates, today, lift, cardio, sunshine, gymBarcode, cardioPlan, restPlan, priorityLifts } =
    await loadFitnessPage(supabase, userId, date);

  // This day's editor, linked from the title bar of its workout, cardio or recovery.
  const editHref = today ? `/workouts/plan/${today.id}?date=${date}` : weekPlanPath(date);
  const editPlan = (
    <Link href={editHref} className="flex min-h-11 items-center text-sm font-medium text-accent-ink active:opacity-70">
      Edit plan
    </Link>
  );
  const nextId = lift ? nextExerciseId(lift.exercises, lift.todaySets) : null;

  return (
    <div className="space-y-4">
      <FitnessHeader
        date={date}
        days={days}
        doneDates={doneDates}
        // Drawn here on the server, so the barcode is part of the page: nothing extra to load.
        barcode={<GymBarcodeCard barcode={gymBarcode} svg={gymBarcode ? gymBarcodeSvg(gymBarcode) : null} />}
      />

      {!today && (
        <p className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted">
          Couldn&apos;t load your plan. Please refresh.
        </p>
      )}

      {/* A new account starts with a blank week: show how to build a plan instead of "Recovery Day". */}
      {isBlankWeek(days) && (
        <section className="space-y-3 rounded-2xl bg-card p-5">
          <p className="text-base font-medium">Build your weekly plan</p>
          <ol className="list-decimal space-y-2 pl-5 text-sm text-muted">
            <li>
              On the <span className="font-medium text-foreground">Plan</span> tab, under Your week, tap the days you
              lift and the days you do cardio. Days left off are rest days.
            </li>
            <li>
              On each lifting day, tap <span className="font-medium text-foreground">Edit plan</span> to name the
              workout (like &ldquo;Legs&rdquo; or &ldquo;Push day&rdquo;) and add its exercises.
            </li>
          </ol>
        </section>
      )}

      {today?.kind === "rest" && cardio && !isBlankWeek(days) && (
        <>
          {/* A rest day, laid out like a cardio day: the recovery you planned on Edit plan (a walk,
              bike ride or yoga) with its Completed box, then this week's goals. */}
          <Panel title="Recovery" icon="yoga" action={editPlan}>
            <PlannedRest
              key={`${date}-${restPlan ? restPlanDone(restPlan, cardio.logs) : false}`}
              date={date}
              plan={restPlan}
              completed={restPlan ? restPlanDone(restPlan, cardio.logs) : false}
              editHref={editHref}
            />
          </Panel>
          <WeeklyCardioGoals totals={cardio.weekTotals} goals={cardio.weeklyGoals} />
        </>
      )}

      {cardio && today && hasCardio(today.kind) && (
        <>
          {/* The cardio you planned for this weekday on Edit plan, with its Completed box. */}
          <Panel title="Cardio" icon={cardioPlan?.kind ?? "run"} action={editPlan}>
            <PlannedCardio
              key={`${date}-${cardioPlan ? completingLog(cardioPlan, cardio.logs) !== null : false}`}
              date={date}
              plan={cardioPlan}
              completed={cardioPlan ? completingLog(cardioPlan, cardio.logs) !== null : false}
              editHref={editHref}
            />
          </Panel>
          <WeeklyCardioGoals totals={cardio.weekTotals} goals={cardio.weeklyGoals} />
        </>
      )}

      {today && lift && (
        <>
          {/* The lifts you're focusing on (picked in Settings), one slim line each. */}
          <PriorityLifts lifts={priorityLifts} />
          {/* The day's workout: one list, in order, with the rest or superset note between exercises. */}
          <Panel title={liftName(today.title)} icon="fitness" action={editPlan}>
            {lift.exercises.length === 0 ? (
              <p className="px-4 py-6 text-center text-sm text-muted">
                No exercises yet. Tap Edit plan to name this workout and add your exercises.
              </p>
            ) : (
              lift.exercises.map((exercise, index) => {
                const target = formatSetsReps(exercise.target_sets, exercise.rep_min, exercise.rep_max);
                const connector = connectorAfter(exercise, index === lift.exercises.length - 1);
                const mySets = lift.todaySets
                  .filter((set) => set.exercise_id === exercise.id)
                  .sort((a, b) => a.set_number - b.set_number);
                const lastTime = latestSets(lift.history, exercise.id);
                // The wheels start where you left off: your last set today, else last workout's first set.
                // The Weight / Time switch starts on whichever kind that set was (Weight if none).
                const seed = mySets.at(-1) ?? lastTime[0];
                const weightSeed = [...mySets].reverse().find((s) => !isTimed(s)) ?? lastTime.find((s) => !isTimed(s));
                const timeSeed = [...mySets].reverse().find(isTimed) ?? lastTime.find(isTimed);
                return (
                  <Fragment key={exercise.id}>
                    <LogExercise
                      number={index + 1}
                      done={exerciseDone(exercise.target_sets, mySets.length)}
                      isNext={exercise.id === nextId}
                      exercise={{ id: exercise.id, name: exercise.name, target }}
                      date={date}
                      todaySets={mySets.map(({ id, weight, reps, seconds }) => ({ id, weight, reps, seconds }))}
                      lastTime={lastTime}
                      bestWeight={lift.bestById.get(exercise.id) ?? null}
                      initialMode={seed && isTimed(seed) ? "time" : "weight"}
                      initialWeight={defaultWeightFor(exercise.name, weightSeed?.weight)}
                      initialReps={defaultRepsFor(exercise.rep_max, weightSeed?.reps)}
                      initialSeconds={defaultSecondsFor(timeSeed?.seconds)}
                    />
                    {connector && (
                      <p
                        className={`border-y border-border bg-background py-1 text-center font-mono text-xs ${
                          connector === "superset" ? "text-accent-ink" : "text-muted"
                        }`}
                      >
                        {connector === "superset" ? "superset · no rest" : formatRest().toLowerCase()}
                      </p>
                    )}
                  </Fragment>
                );
              })
            )}
          </Panel>
        </>
      )}

      {/* Every day, at the very bottom: minutes of sunshine toward your daily target (Settings). */}
      <SunshineLog date={date} minutes={sunshine.minutes} lastMinutes={sunshine.lastMinutes} goal={sunshine.goal} />
    </div>
  );
}
