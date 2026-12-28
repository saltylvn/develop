"use client";

import Link from "next/link";
import { formatDayNumber, formatFullDate, formatWeekdayShort } from "@/lib/dates";
import type { DayKind } from "@/lib/workouts/defaults";
import { KIND_NAME, kindWord } from "@/lib/workouts/weekSetup";
import { useToday } from "@/components/useToday";

export type WorkoutStripDay = {
  dateKey: string;
  kind: DayKind | null; // what the plan says for that weekday
  cardio?: string | null; // on a cardio day: cycle, run or swim, if chosen
  done: boolean; // you logged a workout or cardio that day
};

// The week at a glance: day name, date number, and what kind of day it is (a small plain-text
// word: lift, cycle, run, swim, both or rest).
// A sand ring around the number means you logged a workout or cardio that day (on the
// Weight tab, that you weighed in; there the kind is left empty).
// Days before today are dimmed (logged or not), so the days ahead stand out.
// Tap a day to see its plan. The day you're on is a filled coral circle.
// "use client" because "today" comes from the phone's clock; the server can't know it.
export default function WorkoutWeekStrip({
  days,
  selected,
  basePath,
  doneLabel = "workout logged",
}: {
  days: WorkoutStripDay[];
  selected: string;
  basePath: string; // the page the days link to, e.g. "/workouts"
  doneLabel?: string; // read aloud for a day with a ring, e.g. "weighed in" on the Weight tab
}) {
  // null while the page is first drawn on the server; nothing is dimmed until the phone says what day it is.
  const today = useToday();
  const showKinds = days.some((day) => day.kind !== null);

  return (
    <nav aria-label="Week" className="flex gap-1">
      {days.map((day) => {
        const isSelected = day.dateKey === selected;
        const isPast = today !== null && day.dateKey < today; // "YYYY-MM-DD" keys sort like dates
        const label = [formatFullDate(day.dateKey), day.kind ? KIND_NAME[day.kind] : null, day.done ? doneLabel : null]
          .filter(Boolean)
          .join(", ");
        return (
          <Link
            key={day.dateKey}
            href={`${basePath}?date=${day.dateKey}`}
            aria-current={isSelected ? "date" : undefined}
            aria-label={label}
            className="flex flex-1 flex-col items-center justify-center gap-1 py-2.5 active:opacity-70"
          >
            <span className={`flex flex-col items-center gap-1 ${isPast ? "opacity-40" : ""}`}>
              <span className={`font-mono text-[11px] uppercase ${isSelected ? "font-medium text-foreground" : "text-muted"}`}>
                {formatWeekdayShort(day.dateKey)}
              </span>
              <span
                className={`flex h-8 w-8 items-center justify-center rounded-full border-2 text-sm font-medium ${day.done ? "border-accent" : "border-transparent"} ${
                  isSelected ? "bg-now text-on-now" : ""
                }`}
              >
                {formatDayNumber(day.dateKey)}
              </span>
              {/* What the day is, as a plain-text word. Left out on the Weight tab, which has no kinds. */}
              {showKinds && (
                <span className="flex h-3.5 items-center font-mono text-[9px] uppercase leading-none text-muted" aria-hidden="true">
                  {day.kind ? kindWord(day.kind, day.cardio) : ""}
                </span>
              )}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
