import Link from "next/link";
import { redirect } from "next/navigation";
import GoToToday from "@/components/GoToToday";
import Icon from "@/components/Icon";
import TodayPill from "@/components/TodayPill";
import { PageHead, Panel, Stripe, Tile } from "@/components/ui";
import WeighInCard from "@/components/WeighInCard";
import WeightChart from "@/components/WeightChart";
import WeightProgress from "@/components/WeightProgress";
import WeightWeekStrip from "@/components/WeightWeekStrip";
import { currentUserId } from "@/lib/actionResult";
import { DATABASE_BEHIND_MESSAGE } from "@/lib/dbErrors";
import { formatShortDate, isValidDateKey } from "@/lib/dates";
import { chosenPace, goalNumbers, planSummary, recentTrend, weighInsSinceStart } from "@/lib/weightPlan";
import { loadWeightData } from "@/lib/weightQueries";
import { createClient } from "@/lib/supabase/server";

// The Weight tab: the week calendar, today's weigh-in, a row that opens Nutrition (the food log),
// then one panel with your progress toward your target, a chart, and your weekly pace from Settings
// (weeks to go, goal date).
export default async function WeightPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const { date } = await searchParams;
  // No date in the address? Let the phone work out "today" and jump there.
  if (!date || !isValidDateKey(date)) return <GoToToday to="/weight" />;

  const supabase = await createClient();
  const userId = await currentUserId(supabase);
  if (!userId) redirect("/login");

  const data = await loadWeightData(supabase, userId, date);
  // Your goal's weigh-ins: from your starting date (Settings) on, else all of them.
  const sinceStart = weighInsSinceStart(data.logs, data.startDate, data.startSetting);
  const numbers = goalNumbers({
    ...data,
    first: data.startDate ? (sinceStart[0] ?? null) : data.first,
  });
  const latest = data.logs.at(-1) ?? null;
  const trend = recentTrend(data.logs);

  const pace = chosenPace(data.pace); // your weekly pace from Settings (2 lb if none)
  const plan = numbers && planSummary({ ...numbers, pace, today: date });

  const chart =
    sinceStart.length > 0 ? (
      <WeightChart logs={sinceStart} target={data.targetSetting} today={date} />
    ) : null;

  return (
    <div className="space-y-4">
      {/* The stripe, title and calendar are spaced exactly like Fitness and Nutrition, so they sit
          in the same places on each. */}
      <header className="space-y-4">
        <Stripe label="Weight" />
        <PageHead title="Weight" sub={formatShortDate(date)} action={<TodayPill dateKey={date} href="/weight" />} />

        {/* This week, with a sand ring on each day you weighed in. Tap a day to weigh in for it. */}
        <WeightWeekStrip date={date} logged={data.weekLogged} />
      </header>

      {/* Today's weigh-in first, above your progress and the graph. No key={date} here: on the
          Fitness page that left stale copies on screen. */}
      <WeighInCard date={date} latest={latest} fallback={data.startSetting ?? data.targetSetting} />

      {/* Nutrition lives here (the third tab is Plan): one row that opens the food log for this day. */}
      <Link
        href={`/food?date=${date}`}
        className="flex min-h-14 items-center gap-3 rounded-2xl bg-card px-4 py-2 active:opacity-70"
      >
        <Tile icon="food" />
        <span className="min-w-0 flex-1">
          <span className="block text-base font-medium">Nutrition</span>
          <span className="block text-sm text-muted">Food, water and macros</span>
        </span>
        <Icon name="chevronRight" className="shrink-0 text-muted" />
      </Link>

      {data.databaseBehind && (
        <p role="alert" className="rounded-2xl border border-danger p-4 text-sm text-danger">
          {DATABASE_BEHIND_MESSAGE}
        </p>
      )}

      {/* Your progress and the chart, together in one panel. */}
      {numbers && plan ? (
        <WeightProgress {...numbers} plan={plan} trend={trend} chart={chart} />
      ) : (
        <Panel title="Progress" icon="trendDown">
          <div className="space-y-2 p-4 text-center">
            <p className="text-base font-medium">Set your goal</p>
            <p className="text-sm text-muted">
              {data.targetSetting === null
                ? "Add a target weight in Settings to see your progress, weekly pace and weeks to go."
                : "Log your first weigh-in above to see your progress."}
            </p>
            {data.targetSetting === null && (
              <Link href="/settings#weight-goal" className="inline-flex min-h-11 items-center text-sm font-medium text-accent-ink active:opacity-70">
                Open Settings
              </Link>
            )}
          </div>
          {chart && <div className="border-t border-border px-4 py-3">{chart}</div>}
        </Panel>
      )}
    </div>
  );
}
