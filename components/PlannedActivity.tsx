"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Icon, { type IconName } from "@/components/Icon";
import { Tile } from "@/components/ui";
import type { ActionResult } from "@/lib/actionResult";

// The day's planned activity (cardio, or a rest day's recovery), as a row with a "Completed" box.
// Ticking it logs the activity for this day, so it gets its sand ring on the calendar and counts
// toward the weekly goals; unticking removes it. If the save fails, the tick goes back.
export default function PlannedActivity({
  icon,
  name,
  amount,
  completed,
  save,
}: {
  icon: IconName;
  name: string; // "Cycle"
  amount: string | null; // "12 mi", if a target is set
  completed: boolean; // a log of the planned activity is already there for this day
  save: (done: boolean) => Promise<ActionResult>;
}) {
  const router = useRouter();
  const [checked, setChecked] = useState(completed);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function toggle(next: boolean) {
    setChecked(next); // show the tick straight away
    setError(null);
    startTransition(async () => {
      const result = await save(next);
      if (result.ok) router.refresh();
      else {
        setChecked(!next);
        setError(result.message);
      }
    });
  }

  return (
    <div className="px-4 py-2.5">
      <div className="flex items-center gap-3">
        <Tile icon={icon} done={checked} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-base font-medium">{name}</p>
          <p className="font-mono text-xs text-muted">{amount ? `${amount} planned` : "planned"}</p>
        </div>
        <label className="flex min-h-11 shrink-0 items-center gap-2 font-mono text-xs text-muted">
          completed
          <input
            type="checkbox"
            checked={checked}
            disabled={pending}
            onChange={(event) => toggle(event.target.checked)}
            className="h-6 w-6 accent-[var(--accent)]"
          />
        </label>
      </div>
      {error && (
        <p role="alert" className="mt-1 text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

/** Nothing planned yet: a row that opens the day's editor. */
export function PlanItLink({ href, children }: { href: string; children: string }) {
  return (
    <Link href={href} className="flex min-h-12 items-center justify-between px-4 text-sm text-muted active:opacity-70">
      {children}
      <Icon name="chevronRight" size={18} className="shrink-0" />
    </Link>
  );
}
