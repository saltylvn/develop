import Icon from "@/components/Icon";
import { formatWeight } from "@/lib/workouts/logging";
import type { PriorityLift } from "@/lib/priorityLifts";

// The lifts you're focusing on (picked in Settings), at the top of a lifting day: one slim line each,
// so longer names fit, with your PR (the heaviest weight you've logged for it). A name too long even
// for the full width is cut short with "…" so the PR always shows.
export default function PriorityLifts({ lifts }: { lifts: PriorityLift[] }) {
  if (lifts.length === 0) return null;
  return (
    <ul aria-label="Priority lifts" className="divide-y divide-border rounded-2xl bg-card">
      {lifts.map((lift) => (
        <li key={lift.name} className="flex min-w-0 items-center gap-2 px-3 py-1.5 text-sm">
          <Icon name="star" size={16} className="shrink-0 text-accent-ink" />
          <span className="min-w-0 flex-1 truncate">{lift.name}</span>
          <span className="shrink-0 font-mono text-xs text-muted">
            {lift.best === null ? "PR –" : `PR ${formatWeight(lift.best)}`}
          </span>
        </li>
      ))}
    </ul>
  );
}
