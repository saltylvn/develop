"use client";

import Link from "next/link";
import { useToday } from "@/components/useToday";
import { formatDayNumber, formatFullDate, formatWeekdayShort } from "@/lib/dates";
import { getGoalStatus } from "@/lib/goalStatus";

export type WeekDay = { dateKey: string; calories: number; hasEntries: boolean };

// The whole week at a glance: day name + date number, with a ring for days that have food
// logged: sand at or under your goal, dashed black when over it (a shape, not red, because coral
// already means "the day you're on"). Laid out like the Fitness calendar: a sand check under each
// day you logged food, and days before today dimmed. Tap a day to jump to it; the day you're on is
// a filled coral circle.
// "use client" because "today" comes from the phone's clock; the server can't know it.
export default function WeekStrip({
  days,
  selected,
  goal,
}: {
  days: WeekDay[];
  selected: string;
  goal: number | null;
}) {
  const today = useToday(); // null on the server: nothing is dimmed until the phone says what day it is

  return (
    <nav aria-label="Week" className="flex gap-1">
      {days.map((day) => {
        const isSelected = day.dateKey === selected;
        const isPast = today !== null && day.dateKey < today; // "YYYY-MM-DD" keys sort like dates
        const status = day.hasEntries ? getGoalStatus(day.calories, goal) : null;
        const ring =
          status === "under"
            ? "border-accent"
            : status === "over"
              ? "border-dashed border-foreground"
              : status === "none"
                ? "border-muted"
                : "border-transparent";

        return (
          <Link
            key={day.dateKey}
            href={`/food?date=${day.dateKey}`}
            aria-current={isSelected ? "date" : undefined}
            aria-label={`${formatFullDate(day.dateKey)}${day.hasEntries ? ", food logged" : ""}${status === "over" ? ", over your goal" : ""}`}
            className="flex flex-1 flex-col items-center justify-center gap-1 py-2.5 active:opacity-70"
          >
            <span className={`flex flex-col items-center gap-1 ${isPast ? "opacity-40" : ""}`}>
              <span className={`font-mono text-[11px] uppercase ${isSelected ? "font-medium text-foreground" : "text-muted"}`}>
                {formatWeekdayShort(day.dateKey)}
              </span>
              <span
                className={`flex h-8 w-8 items-center justify-center rounded-full border-2 text-sm font-medium ${ring} ${
                  isSelected ? "bg-now text-on-now" : ""
                }`}
              >
                {formatDayNumber(day.dateKey)}
              </span>
              {/* A sand check on days you logged food (drawn here, not the ✅ emoji), in the same row and size as the Fitness day icons, so both calendars
                  match. Days with nothing logged keep the row empty. */}
              <span className="flex h-4 items-center justify-center" aria-hidden="true">
                {day.hasEntries && (
                  <span className="flex h-4 w-4 items-center justify-center rounded-full bg-accent">
                    <svg viewBox="0 0 16 16" className="h-3 w-3" fill="none" stroke="var(--on-accent)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="3.5,8.5 6.5,11.5 12.5,4.5" />
                    </svg>
                  </span>
                )}
              </span>
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
