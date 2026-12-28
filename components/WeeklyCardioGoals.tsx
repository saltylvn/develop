import Link from "next/link";
import Icon from "@/components/Icon";
import { Panel } from "@/components/ui";
import { CARDIO, CARDIO_KINDS, formatDistance, type CardioKind } from "@/lib/cardio";
import { goalProgress, type WeeklyGoals } from "@/lib/cardioGoals";

// "This week" progress toward your weekly distance goals, shown on cardio and rest days.
// Run, cycle and walk show up while they have a goal; swim shows once it has a goal
// or you've swum this week, one compact line each. The bars are sand, with a check once the goal is reached.
export default function WeeklyCardioGoals({
  totals,
  goals,
}: {
  totals: Record<CardioKind, number>;
  goals: WeeklyGoals;
}) {
  const rows = CARDIO_KINDS.filter((kind) => goals[kind] !== null || totals[kind] > 0);

  return (
    <Panel
      title="This week"
      icon="target"
      action={
        <Link href="/settings#goals" className="flex min-h-11 items-center text-sm font-medium text-accent-ink active:opacity-70">
          Edit goals
        </Link>
      }
    >
      {rows.length === 0 ? (
        <p className="px-4 py-3 text-sm text-muted">No weekly goals set. Tap Edit goals to add some.</p>
      ) : (
        // One line per kind: icon and name, a thin bar, then "done / goal" (a check once reached).
        <div className="space-y-2 px-4 py-3">
          {rows.map((kind) => {
            const { unit, label } = CARDIO[kind];
            const goal = goals[kind];
            const progress = goalProgress(totals[kind], goal);
            return (
              <div key={kind} className="flex items-center gap-3">
                <p className="flex w-20 shrink-0 items-center gap-2 text-sm">
                  <Icon name={kind} size={18} className="shrink-0 text-muted" /> {label}
                </p>
                <div
                  role={progress ? "progressbar" : undefined}
                  aria-label={progress ? `${label} distance toward weekly goal` : undefined}
                  aria-valuemin={progress ? 0 : undefined}
                  aria-valuemax={progress ? (goal ?? 0) : undefined}
                  aria-valuenow={progress ? totals[kind] : undefined}
                  className="h-1.5 flex-1 overflow-hidden rounded-full bg-border"
                >
                  {progress && <div className="h-full rounded-full bg-accent" style={{ width: `${progress.percent}%` }} />}
                </div>
                <p className="flex shrink-0 items-center gap-1 font-mono text-xs">
                  {progress?.reached && (
                    <>
                      <Icon name="check" size={14} className="text-accent-ink" />
                      <span className="sr-only">Goal reached: </span>
                    </>
                  )}
                  <span>
                    {formatDistance(totals[kind], unit)}
                    {goal !== null && <span className="text-muted"> / {formatDistance(goal, unit)}</span>}
                  </span>
                </p>
              </div>
            );
          })}
        </div>
      )}
    </Panel>
  );
}
