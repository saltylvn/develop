import Link from "next/link";
import type { ReactNode } from "react";
import Icon from "@/components/Icon";
import TodayPill from "@/components/TodayPill";
import { PageHead, Stripe } from "@/components/ui";
import WeekStrip, { type WeekDay } from "@/components/WeekStrip";
import { addDays, formatShortDate } from "@/lib/dates";

const arrowClass = "flex h-11 w-8 shrink-0 items-center justify-center rounded-full text-muted active:bg-card-2";

// The top of the Nutrition page (opened from the Weight tab), laid out like the Fitness and Weight
// tabs: a "Weight" link back, the page's stripe and title with "Today / Jump to today", then the
// week calendar in a card (a ring per day, against your calorie goal; it also shows which day
// you're on), then the day's calories card and the macros card.
export default function NutritionHeader({
  date,
  goal,
  week,
  calories,
  macros,
}: {
  date: string;
  goal: number | null;
  week: WeekDay[];
  calories: ReactNode; // the CaloriesCard for this day (above the macros)
  macros: ReactNode; // the MacrosCard for this day
}) {
  return (
    <header className="space-y-4">
      {/* Back to the Weight tab, on the same day. A plain link (not the browser's "back"), so it
          goes to Weight even after you've flipped through several days here. */}
      <Link
        href={`/weight?date=${date}`}
        className="-ml-1.5 -mb-2 flex min-h-11 w-fit items-center gap-0.5 pr-2 text-sm font-medium text-accent-ink active:opacity-70"
      >
        <Icon name="chevronLeft" size={18} />
        Weight
      </Link>
      <Stripe label="Nutrition" />
      <PageHead title="Nutrition" sub={formatShortDate(date)} action={<TodayPill dateKey={date} href="/food" />} />

      {/* This week: a ring on each day you logged food. */}
      <div className="flex items-center rounded-2xl bg-card px-0.5">
        <Link href={`/food?date=${addDays(date, -7)}`} aria-label="Previous week" className={arrowClass}>
          <Icon name="chevronLeft" />
        </Link>
        <div className="min-w-0 flex-1">
          <WeekStrip days={week} selected={date} goal={goal} />
        </div>
        <Link href={`/food?date=${addDays(date, 7)}`} aria-label="Next week" className={arrowClass}>
          <Icon name="chevronRight" />
        </Link>
      </div>

      {calories}

      {macros}
    </header>
  );
}
