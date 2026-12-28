import Link from "next/link";
import CalorieRing from "@/components/CalorieRing";
import Icon from "@/components/Icon";
import type { GoalStatus } from "@/lib/goalStatus";

const fmt = (n: number) => n.toLocaleString("en-US");

type Macro = { label: string; grams: number; goal: number | null };

// The day's calories and macros in one card. On top, the ring with what you've eaten, and beside it
// how much is left (or a warning sign and how far over you are). Below, protein, carbs and fat, each
// with a thin bar filling toward its goal. A macro bar stays sand even past the goal: going over on
// protein isn't a problem, so it isn't flagged.
export default function DayTotalsCard({
  calories,
  goal,
  status,
  macros,
}: {
  calories: number;
  goal: number | null;
  status: GoalStatus;
  macros: Macro[];
}) {
  const over = goal !== null && calories > goal;
  return (
    <section aria-label="Calories and macros" className="divide-y divide-border overflow-hidden rounded-2xl bg-card">
      <div className="flex items-center gap-4 p-3">
        <CalorieRing calories={calories} goal={goal} status={status} />
        {goal ? (
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 font-display text-2xl font-medium tabular-nums">
              {over && <Icon name="alert" size={20} className="shrink-0" />}
              {fmt(Math.abs(goal - calories))}
            </p>
            <p className="font-mono text-xs text-muted">
              {over ? "kcal over" : "kcal left of"} {over ? `your ${fmt(goal)}` : fmt(goal)}
            </p>
          </div>
        ) : (
          <Link href="/settings#goals" className="flex min-h-11 items-center text-sm font-medium text-accent-ink">
            Set a calorie goal
          </Link>
        )}
      </div>

      <div className="grid grid-cols-3 divide-x divide-border">
        {macros.map(({ label, grams, goal: target }) => (
          <div key={label} className="min-w-0 px-3 py-2.5">
            <p className="font-display text-lg font-medium leading-tight tabular-nums">{fmt(grams)}</p>
            <p className="truncate font-mono text-[11px] text-muted">
              {target ? `/${fmt(target)} ` : "g "}
              {label.toLowerCase()}
            </p>
            <div
              role={target ? "progressbar" : undefined}
              aria-label={target ? `${label} toward daily goal` : undefined}
              aria-valuemin={target ? 0 : undefined}
              aria-valuemax={target ?? undefined}
              aria-valuenow={target ? grams : undefined}
              className="mt-1.5 h-1 overflow-hidden rounded-full bg-border"
            >
              {target ? (
                <div className="h-full rounded-full bg-accent" style={{ width: `${Math.min(100, (grams / target) * 100)}%` }} />
              ) : null}
            </div>
          </div>
        ))}
      </div>

      {macros.every((macro) => macro.goal === null) && (
        <Link href="/settings#goals" className="flex min-h-11 items-center px-3 text-sm font-medium text-accent-ink">
          Set macro goals
        </Link>
      )}
    </section>
  );
}
