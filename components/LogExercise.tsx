"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import BottomSheet from "@/components/BottomSheet";
import Icon from "@/components/Icon";
import { useToday } from "@/components/useToday";
import WheelPicker from "@/components/WheelPicker";
import { deleteSet, logSet } from "@/app/(tabs)/workouts/log-actions";
import {
  formatDuration,
  formatSet,
  formatWeight,
  MINUTE_OPTIONS,
  REP_OPTIONS,
  SECOND_OPTIONS,
  summarizeSets,
  WEIGHT_OPTIONS,
  type LoggedSet,
} from "@/lib/workouts/logging";

type SetRow = LoggedSet & { id: string };
type Mode = "weight" | "time";

const MODES: { mode: Mode; label: string }[] = [
  { mode: "weight", label: "Weight" },
  { mode: "time", label: "Time" },
];

type Props = {
  number: number; // its place in the workout, from 1
  done: boolean; // every target set is logged
  isNext: boolean; // the first exercise that isn't done yet
  exercise: { id: string; name: string; target: string }; // target like "3 × 8–12" (may be empty)
  date: string; // the day being logged
  todaySets: SetRow[]; // sets already logged today for this exercise
  lastTime: LoggedSet[]; // the previous workout's sets
  bestWeight: number | null; // the heaviest weight ever logged for this exercise
  initialMode: Mode; // Weight, unless your last set of this exercise was timed
  initialWeight: number; // where the weight wheel starts
  initialReps: number; // where the reps wheel starts
  initialSeconds: number; // where the time wheels start
};

// One exercise, as a row in the day's list: its number (a sand check once every set is logged), its
// name, target and best, today's sets as small tags (or last time's), and a "Log" button. On today's
// page the exercise you're up to is marked "next" in coral. The button opens a sheet where you
// spin the weight and reps wheels and tap "Add set" for every set you do. A
// Weight / Time switch swaps them for minutes and seconds wheels (planks, wall sits...).
export default function LogExercise({
  number,
  done,
  isNext,
  exercise,
  date,
  todaySets,
  lastTime,
  bestWeight,
  initialMode,
  initialWeight,
  initialReps,
  initialSeconds,
}: Props) {
  const router = useRouter();
  const next = useToday() === date && isNext; // only today has a "next"
  const [open, setOpen] = useState(false);
  const [weight, setWeight] = useState(initialWeight);
  const [reps, setReps] = useState(initialReps);
  const [mode, setMode] = useState<Mode>(initialMode);
  const [minutes, setMinutes] = useState(Math.floor(initialSeconds / 60));
  const [seconds, setSeconds] = useState(initialSeconds % 60);
  const totalSeconds = minutes * 60 + seconds;
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function addSet() {
    setError(null);
    startTransition(async () => {
      if (mode === "time" && totalSeconds === 0) {
        setError("Pick a time first.");
        return;
      }
      const result = await logSet(
        mode === "time"
          ? { date, exerciseId: exercise.id, mode, seconds: totalSeconds }
          : { date, exerciseId: exercise.id, mode, weight, reps },
      );
      if (result.ok) router.refresh(); // reload today's sets from the server
      else setError(result.message);
    });
  }

  function removeSet(set: SetRow, number: number) {
    if (!window.confirm(`Delete set ${number} (${formatSet(set)})?`)) return;
    setError(null);
    startTransition(async () => {
      const result = await deleteSet(set.id);
      if (result.ok) router.refresh();
      else setError(result.message);
    });
  }

  return (
    <>
      <div className="flex items-center gap-3 px-3 py-2.5">
        <span
          aria-hidden="true"
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border font-mono text-xs ${
            done
              ? "border-accent/40 bg-accent/15 text-accent-ink"
              : next
                ? "border-now text-now-ink"
                : "border-border bg-card-2 text-muted"
          }`}
        >
          {done ? <Icon name="check" size={16} /> : number}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="flex items-baseline gap-2">
            <span className="line-clamp-2 text-base font-medium leading-snug">{exercise.name}</span>
            {done && <span className="sr-only">done</span>}
            {next && <span className="shrink-0 font-mono text-xs text-now-ink">next</span>}
          </h3>
          <p className="truncate font-mono text-xs text-muted">
            {exercise.target || "no sets & reps yet"}
            {bestWeight !== null && ` · best ${formatWeight(bestWeight)} lb`}
          </p>
          {todaySets.length > 0 ? (
            <ul aria-label="Today's sets" className="mt-1 flex flex-wrap gap-1">
              {todaySets.map((set) => (
                <li
                  key={set.id}
                  className="rounded-md border border-accent/40 bg-accent/15 px-1.5 py-px font-mono text-xs text-accent-ink"
                >
                  {formatSet(set)}
                </li>
              ))}
            </ul>
          ) : (
            <p className="font-mono text-xs text-muted">
              {lastTime.length > 0 ? `last: ${summarizeSets(lastTime)}` : "not logged yet"}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={`Log ${exercise.name}`}
          className="min-h-11 shrink-0 rounded-lg bg-primary px-4 text-base font-medium text-on-primary active:opacity-80"
        >
          Log
        </button>
      </div>

      <BottomSheet open={open} onClose={() => setOpen(false)} label={`Log ${exercise.name}`}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-xl font-semibold">{exercise.name}</h2>
            {exercise.target && <p className="mt-0.5 font-mono text-xs text-muted">target {exercise.target}</p>}
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="min-h-11 shrink-0 rounded-xl px-3 text-base font-semibold text-accent-ink active:opacity-70"
          >
            Done
          </button>
        </div>

        {(bestWeight !== null || lastTime.length > 0) && (
          <div className="space-y-0.5 font-mono text-xs text-muted">
            {bestWeight !== null && <p>best {formatWeight(bestWeight)} lb</p>}
            {lastTime.length > 0 && <p>last: {summarizeSets(lastTime)}</p>}
          </div>
        )}

        {todaySets.length > 0 && (
          <ul className="divide-y divide-border overflow-hidden rounded-2xl bg-card">
            {todaySets.map((set, index) => (
              <li key={set.id} className="flex min-h-12 items-center justify-between px-4">
                <span className="text-base">
                  <span className="font-mono text-xs text-muted">set {index + 1}</span>
                  <span className="ml-3 font-semibold tabular-nums">
                    {set.seconds !== null ? formatDuration(set.seconds) : `${formatWeight(set.weight ?? 0)} lb × ${set.reps}`}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => removeSet(set, index + 1)}
                  disabled={pending}
                  aria-label={`Delete set ${index + 1}`}
                  className="flex h-11 w-11 items-center justify-center rounded-full text-lg text-danger active:bg-border disabled:opacity-40"
                >
                  <Icon name="x" size={18} />
                </button>
              </li>
            ))}
          </ul>
        )}

        {/* Log by weight (the default) or by time. */}
        <div role="radiogroup" aria-label="Log by" className="grid grid-cols-2 gap-1 rounded-xl bg-card p-1">
          {MODES.map((option) => (
            <button
              key={option.mode}
              type="button"
              role="radio"
              aria-checked={mode === option.mode}
              onClick={() => {
                setMode(option.mode);
                setError(null);
              }}
              className={`min-h-11 rounded-lg text-base font-semibold active:opacity-80 ${
                mode === option.mode ? "bg-accent text-on-accent" : "text-muted"
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>

        {mode === "weight" ? (
          <div className="flex gap-3">
            <WheelPicker
              label="Weight (lb)"
              options={WEIGHT_OPTIONS}
              value={weight}
              onChange={setWeight}
              format={formatWeight}
            />
            <WheelPicker label="Reps" options={REP_OPTIONS} value={reps} onChange={setReps} />
          </div>
        ) : (
          <div className="flex gap-3">
            <WheelPicker label="Minutes" options={MINUTE_OPTIONS} value={minutes} onChange={setMinutes} />
            <WheelPicker
              label="Seconds"
              options={SECOND_OPTIONS}
              value={seconds}
              onChange={setSeconds}
              format={(s) => String(s).padStart(2, "0")}
            />
          </div>
        )}

        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}

        <button
          type="button"
          onClick={addSet}
          disabled={pending}
          className="min-h-14 w-full rounded-lg bg-primary text-base font-semibold text-on-primary active:opacity-80 disabled:opacity-60"
        >
          {pending
            ? "Saving…"
            : `Add set ${todaySets.length + 1} · ${
                mode === "time" ? formatDuration(totalSeconds) : `${formatWeight(weight)} lb × ${reps}`
              }`}
        </button>
      </BottomSheet>
    </>
  );
}
