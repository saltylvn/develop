"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { saveWeekPlan } from "@/app/(tabs)/workouts/week-actions";
import type { DayKind } from "@/lib/workouts/defaults";
import {
  dayPlan,
  hasCardio,
  hasLift,
  PLANNABLE_WEEKDAYS,
  toggleCardio,
  toggleLift,
  type DayPlan,
  type PlanCardio,
} from "@/lib/workouts/weekSetup";

const LETTERS = ["M", "T", "W", "TH", "F", "SA", "SU"]; // Monday to Sunday
const NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const ROWS: { row: "lift" | PlanCardio; label: string; spoken: string }[] = [
  { row: "lift", label: "Lift", spoken: "lifting" },
  { row: "cycle", label: "Cycle", spoken: "cycling" },
  { row: "run", label: "Run", spoken: "running" },
  { row: "swim", label: "Swim", spoken: "swimming" },
];

const SAVE_DELAY_MS = 600; // wait for a short pause in tapping, then save once

// "Your week" on the Plan tab (and Edit plan): four rows of small day toggles, Lift, Cycle, Run
// and Swim, each on one line, Monday to Sunday, with the labels and day letters in the plain-text
// font. A day turns sand when it's on. Lifting is separate from cardio, so a day can have both;
// a day has one cardio at most (tapping another row switches it); a day that's off in every row
// is a rest day. A cardio day from before there was a choice shows a dashed outline in all three
// cardio rows until you pick one. Changes save by themselves a moment after you stop tapping.
export default function WeekSetup({
  days,
  editPlanHref,
}: {
  days: { weekday: number; kind: DayKind; cardio_plan_kind?: string | null }[];
  editPlanHref?: string; // on the Plan tab: an "Edit plan" link to the whole week's plan
}) {
  const router = useRouter();
  const onServer = PLANNABLE_WEEKDAYS.map((weekday) => {
    const day = days.find((d) => d.weekday === weekday);
    return dayPlan(day?.kind ?? "rest", day?.cardio_plan_kind);
  });
  const [week, setWeek] = useState<DayPlan[]>(onServer);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const lastSaved = useRef(week); // what the server has, to undo a failed save
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  // "Add to my plan" can turn a day into a lifting day while this is on screen. Take that on, or the
  // next tap here would save the old week over it.
  const latest = JSON.stringify(onServer);
  const [seen, setSeen] = useState(latest);
  if (latest !== seen && status !== "saving") {
    setSeen(latest);
    setWeek(onServer);
  }
  useEffect(() => {
    lastSaved.current = JSON.parse(seen);
  }, [seen]);

  function tap(index: number, row: "lift" | PlanCardio) {
    const next = row === "lift" ? toggleLift(week, index) : toggleCardio(week, index, row);
    setWeek(next);
    setError(null);
    setStatus("saving");
    clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      const result = await saveWeekPlan(Object.fromEntries(next.map((day, i) => [PLANNABLE_WEEKDAYS[i], day])));
      if (result.ok) {
        lastSaved.current = next;
        setStatus("saved");
        router.refresh();
      } else {
        setWeek(lastSaved.current); // put the toggles back the way they're saved
        setError(result.message);
        setStatus("error");
      }
    }, SAVE_DELAY_MS);
  }

  return (
    <section aria-label="Your week" className="rounded-2xl bg-card px-3 py-2">
      {ROWS.map(({ row, label, spoken }) => (
        // One line per row: the label, then the seven days left to right.
        <div key={row} className="flex items-center gap-2">
          <p className="eyebrow w-14 shrink-0">{label}</p>
          <div className="grid flex-1 grid-cols-7 gap-1">
            {LETTERS.map((letter, i) => {
              const day = week[i];
              const on = row === "lift" ? hasLift(day.kind) : day.cardio === row;
              // Cardio is planned for the day, but which one hasn't been chosen yet.
              const unchosen = row !== "lift" && hasCardio(day.kind) && day.cardio === null;
              return (
                // The button is taller than the small square inside it, so it's still easy to tap.
                <button
                  key={letter}
                  type="button"
                  aria-pressed={on}
                  aria-label={`${NAMES[i]} ${spoken}${unchosen ? " (cardio not chosen yet)" : ""}`}
                  onClick={() => tap(i, row)}
                  className="flex h-9 items-center justify-center active:opacity-70"
                >
                  <span
                    className={`flex h-7 w-full items-center justify-center rounded-md font-mono text-xs font-medium ${
                      on
                        ? "bg-accent text-on-accent"
                        : unchosen
                          ? "border border-dashed border-accent text-muted"
                          : "bg-card-2 text-muted"
                    }`}
                  >
                    {letter}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ))}

      <div className="flex min-h-9 items-center justify-between gap-2">
        <p role="status" className={`min-w-0 font-mono text-xs ${status === "error" ? "text-danger" : "text-muted"}`}>
          {status === "error" ? error : status === "saving" ? "saving…" : status === "saved" ? "saved" : "no row = rest day"}
        </p>
        {editPlanHref && (
          <Link
            href={editPlanHref}
            className="-my-1 flex min-h-11 shrink-0 items-center text-sm font-medium text-accent-ink active:opacity-70"
          >
            Edit plan
          </Link>
        )}
      </div>
    </section>
  );
}
