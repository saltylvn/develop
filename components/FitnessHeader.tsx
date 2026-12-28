import type { ReactNode } from "react";
import Link from "next/link";
import Icon from "@/components/Icon";
import TodayPill from "@/components/TodayPill";
import { PageHead, Stripe } from "@/components/ui";
import WorkoutWeekStrip from "@/components/WorkoutWeekStrip";
import { addDays, formatShortDate, isoWeekday, weekDays } from "@/lib/dates";
import type { WorkoutDay } from "@/lib/workouts/plan";

const arrowClass = "flex h-11 w-8 shrink-0 items-center justify-center rounded-full text-muted active:bg-card-2";

// The top of the Fitness page, laid out like Weight and Nutrition: the page's stripe and title,
// your gym check-in barcode (`barcode`), then the week calendar in a card (a sand ring on every
// day you logged a workout or cardio). Which days are lifting and cardio days is set on
// the Plan tab.
export default function FitnessHeader({
  date,
  days,
  doneDates,
  barcode,
}: {
  date: string;
  days: WorkoutDay[]; // your weekly plan
  doneDates: string[]; // dates you logged a workout or cardio
  barcode?: ReactNode; // the gym check-in barcode card, above the calendar
}) {
  const basePath = "/workouts";
  const byWeekday = new Map(days.map((d) => [d.weekday, d]));
  const done = new Set(doneDates);

  return (
    <header className="space-y-4">
      <Stripe label="Fitness" />
      <PageHead title="Fitness" sub={formatShortDate(date)} action={<TodayPill dateKey={date} href={basePath} />} />

      {/* The gym check-in barcode, first: it's what you need as you walk in. */}
      {barcode}

      {/* This week, with a sand ring on every day you logged a workout or cardio. */}
      <div className="flex items-center rounded-2xl bg-card px-0.5">
        <Link href={`${basePath}?date=${addDays(date, -7)}`} aria-label="Previous week" className={arrowClass}>
          <Icon name="chevronLeft" />
        </Link>
        <div className="min-w-0 flex-1">
          <WorkoutWeekStrip
            selected={date}
            basePath={basePath}
            days={weekDays(date).map((dateKey) => ({
              dateKey,
              kind: byWeekday.get(isoWeekday(dateKey))?.kind ?? null,
              cardio: byWeekday.get(isoWeekday(dateKey))?.cardio_plan_kind,
              done: done.has(dateKey),
            }))}
          />
        </div>
        <Link href={`${basePath}?date=${addDays(date, 7)}`} aria-label="Next week" className={arrowClass}>
          <Icon name="chevronRight" />
        </Link>
      </div>
    </header>
  );
}
