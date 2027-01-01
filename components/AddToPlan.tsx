"use client";

import { useEffect, useState, useTransition } from "react";
import { addToPlan, loadPlanToAddTo } from "@/app/(tabs)/plan/article-actions";
import BottomSheet from "@/components/BottomSheet";
import Icon from "@/components/Icon";
import type { SavedArticle } from "@/lib/savedArticles";
import { planAddition, type DayExercise } from "@/lib/workouts/addToPlan";
import { formatSetsReps, type WorkoutDay } from "@/lib/workouts/plan";
import { dayTitle } from "@/lib/workouts/weekSetup";

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

// "Add to my plan" on a saved article: tick exercises, pick a day, see what that day becomes, then
// save. It only adds to the day; nothing in your plan changes before the last button.
export default function AddToPlan({ article, onClose, onAdded }: { article: SavedArticle; onClose: () => void; onAdded: (day: string) => void }) {
  const [plan, setPlan] = useState<{ days: WorkoutDay[]; exercises: DayExercise[] } | "loading" | "failed">("loading");
  const [names, setNames] = useState<string[]>([]);
  const [dayId, setDayId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const all = article.exercises;

  useEffect(() => {
    let open = true;
    loadPlanToAddTo()
      .catch(() => ({ ok: false as const }))
      .then((result) => open && setPlan(result.ok ? result : "failed"));
    return () => {
      open = false;
    };
  }, []);

  const loaded = typeof plan === "object" ? plan : null;
  const day = loaded?.days.find((d) => d.id === dayId);
  const existing = loaded?.exercises.filter((e) => e.day_id === dayId) ?? [];
  const change = day && planAddition(day, existing, all.filter((e) => names.includes(e.name)));
  const adding = change && "add" in change ? change.add : [];
  const dayName = day ? DAYS[day.weekday - 1] : "";

  function save() {
    setError(null);
    startTransition(async () => {
      const result = await addToPlan({ articleId: article.id, dayId, names }).catch(() => ({ ok: false as const, message: "Couldn't save. Please try again." }));
      if (result.ok) onAdded(dayName);
      else setError(result.message);
    });
  }

  return (
    <BottomSheet open onClose={onClose} label="Add to my plan">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-xl font-semibold">Add to my plan</h2>
        <button type="button" onClick={onClose} className="min-h-11 shrink-0 rounded-xl px-3 text-base font-semibold text-accent-ink active:opacity-70">
          Cancel
        </button>
      </div>

      <fieldset>
        <legend className="sr-only">Exercises to add</legend>
        <div className="flex items-center justify-between gap-3">
          <span role="status" className="font-mono text-xs text-muted">
            {names.length} of {all.length} picked
          </span>
          <button
            type="button"
            onClick={() => setNames(names.length === all.length ? [] : all.map((e) => e.name))}
            className="min-h-11 text-sm font-medium text-accent-ink active:opacity-70"
          >
            {names.length === all.length ? "Clear" : "Pick all"}
          </button>
        </div>
        <ul className="max-h-[38dvh] divide-y divide-border overflow-y-auto rounded-2xl bg-card px-3">
          {all.map((exercise) => (
            <li key={exercise.name}>
              <label className="flex min-h-11 items-center gap-3 py-1">
                <input
                  type="checkbox"
                  checked={names.includes(exercise.name)}
                  onChange={(event) => setNames((now) => (event.target.checked ? [...now, exercise.name] : now.filter((n) => n !== exercise.name)))}
                  className="h-5 w-5 shrink-0 accent-[var(--accent)]"
                />
                <span className="min-w-0 flex-1 text-sm">{exercise.name}</span>
                <span className="shrink-0 font-mono text-xs text-muted">{formatSetsReps(exercise.sets, exercise.rep_min, exercise.rep_max)}</span>
              </label>
            </li>
          ))}
        </ul>
      </fieldset>

      {plan === "failed" ? (
        <p role="alert" className="text-sm text-danger">
          Couldn&apos;t load your plan. Close this and try again.
        </p>
      ) : (
        <label className="block space-y-1">
          <span className="text-sm text-muted">Day</span>
          <select
            value={dayId}
            onChange={(event) => setDayId(event.target.value)}
            disabled={!loaded}
            className="min-h-12 w-full rounded-xl border border-border bg-background px-3 text-base"
          >
            <option value="">{loaded ? "Pick a day" : "Loading your plan…"}</option>
            {loaded?.days.map((d) => (
              <option key={d.id} value={d.id}>
                {DAYS[d.weekday - 1]} · {dayTitle(d)}
              </option>
            ))}
          </select>
        </label>
      )}

      {day && change && names.length > 0 && (
        <section aria-label="What changes" className="space-y-1 rounded-2xl bg-card px-3 py-2">
          <p className="font-mono text-xs text-muted">
            {dayName} · {"becomes" in change && change.becomes ? `${dayTitle(day)} → ${dayTitle(change.becomes)}` : dayTitle(day)}
          </p>
          {"problem" in change ? (
            <p className="text-sm">{change.problem}</p>
          ) : (
            <>
              <ul className="text-sm">
                {existing.map((e, i) => (
                  <li key={i} className="flex justify-between gap-3 py-0.5 text-muted">
                    <span>{e.name}</span>
                    <span className="shrink-0 font-mono text-xs">{formatSetsReps(e.target_sets, e.rep_min, e.rep_max)}</span>
                  </li>
                ))}
                {adding.map((e) => (
                  <li key={e.name} className="flex justify-between gap-3 py-0.5">
                    <span className="flex items-center gap-1.5">
                      <Icon name="plus" size={14} className="shrink-0 text-accent-ink" />
                      {e.name}
                    </span>
                    <span className="shrink-0 font-mono text-xs">{formatSetsReps(e.sets, e.rep_min, e.rep_max)}</span>
                  </li>
                ))}
              </ul>
              {change.already.length > 0 && <p className="text-xs text-muted">Already on {dayName}, so left as it is: {change.already.join(", ")}.</p>}
            </>
          )}
        </section>
      )}

      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <button
        type="button"
        onClick={save}
        disabled={pending || adding.length === 0}
        className="min-h-14 w-full rounded-lg bg-primary text-base font-semibold text-on-primary active:opacity-80 disabled:opacity-60"
      >
        {pending ? "Adding…" : adding.length > 0 ? `Add ${adding.length} to ${dayName}` : "Pick exercises and a day"}
      </button>
    </BottomSheet>
  );
}
