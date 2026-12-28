import Link from "next/link";
import type { ReactNode } from "react";
import Icon from "@/components/Icon";
import { Panel, Stats } from "@/components/ui";
import { formatDayNumber, formatShortMonth } from "@/lib/dates";
import { formatWeightLb } from "@/lib/weight";
import type { PlanSummary } from "@/lib/weightPlan";

const shortDate = (key: string) => `${formatShortMonth(key)} ${formatDayNumber(key)}`;
const signed = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toFixed(1)}`;

// Your goal at a glance, in one panel: start -> current -> target, a progress bar,
// the chart of your weigh-ins, then the pace you need each week, how many weeks that
// takes, and the date you'd get there.
export default function WeightProgress({
  start,
  current,
  target,
  plan,
  trend,
  chart,
}: {
  start: number;
  current: number;
  target: number;
  plan: PlanSummary;
  trend: number | null; // your actual lb per week over the last 4 weeks (negative = losing)
  chart: ReactNode; // the weigh-in chart (WeightChart), or nothing before your first weigh-in
}) {
  const verb = plan.direction === "gain" || (plan.direction === "done" && target > start) ? "gained" : "lost";
  const percent = Math.round(plan.progress * 100);

  return (
    <Panel
      title="Progress"
      icon="trendDown"
      action={
        <Link href="/settings#weight-goal" className="flex min-h-11 items-center text-sm font-medium text-accent-ink active:opacity-70">
          Edit goal
        </Link>
      }
    >
      <Stats
        items={[
          { label: "start", value: formatWeightLb(start) },
          { label: "current", value: formatWeightLb(current), strong: true },
          { label: "target", value: formatWeightLb(target) },
        ]}
      />

      <div className="space-y-3 border-t border-border px-4 py-3">
        <div className="space-y-1.5">
          {/* How far you've come, in words and as a bar. */}
          <p className="flex items-baseline justify-between text-sm font-medium tabular-nums">
            <span>
              {plan.doneLb >= 0
                ? `${formatWeightLb(plan.doneLb)} of ${formatWeightLb(plan.totalLb)} lb ${verb}`
                : `${formatWeightLb(-plan.doneLb)} lb past your start`}
            </span>
            <span className="font-mono">{percent}%</span>
          </p>
          <div
            className="h-2 overflow-hidden rounded-full bg-border"
            role="progressbar"
            aria-label="Progress to target"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
          >
            <div className="h-full rounded-full bg-accent" style={{ width: `${percent}%` }} />
          </div>
        </div>

        {chart}
      </div>

      <div className="border-t border-border">
        {plan.direction === "done" ? (
          <p className="flex items-center justify-center gap-2 p-3 text-base font-medium">
            <Icon name="check" size={18} className="text-accent-ink" />
            You&apos;re at your target
          </p>
        ) : (
          <Stats
            items={[
              { label: "lb / week", value: plan.pace === null ? "—" : formatWeightLb(plan.pace) },
              { label: "weeks to go", value: plan.weeks === null ? "—" : String(plan.weeks) },
              { label: "goal date", value: plan.goalDate === null ? "—" : shortDate(plan.goalDate) },
            ]}
          />
        )}
      </div>

      {/* Your recent trend, as a plain-text line. */}
      {plan.direction !== "done" && trend !== null && (
        <p className="border-t border-border px-4 py-2 font-mono text-xs text-muted tabular-nums">
          last 4 weeks: {signed(trend)} lb/week
          {plan.pace !== null && ` · ${(plan.direction === "lose" ? -trend : trend) >= plan.pace ? "on pace" : "behind pace"}`}
        </p>
      )}
    </Panel>
  );
}
