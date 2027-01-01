"use client";

import { useState, useTransition } from "react";
import { decideLiftingAdvice } from "@/app/(tabs)/coach-actions";
import Icon from "@/components/Icon";
import { Panel } from "@/components/ui";
import { formatShortDate } from "@/lib/dates";
import { basisText, type AdviceAction, type AdviceItem, type AdviceSource, type AdviceState, type AdviceTarget, type LiftingAdvice } from "@/lib/liftingAdvice";
import { formatSetsReps } from "@/lib/workouts/plan";

const DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];

// Your coach's advice on your lifting plan, on the Plan tab: what it thinks of the plan, then up to
// three suggestions, each with what your log says, what the article says, and a link to the article.
export default function LiftingAdviceCard({ advice, demo }: { advice: LiftingAdvice; demo: boolean }) {
  return (
    <Panel
      title="Lifting plan advice"
      icon="fitness"
      action={
        <span className="font-mono text-xs text-muted">
          {demo ? "sample" : "coach"} · {formatShortDate(advice.forDate)}
        </span>
      }
    >
      <div className="divide-y divide-border">
        <div className="px-4 py-2.5">
          <h3 className="text-base font-medium">{advice.headline}</h3>
          <p className="text-sm text-muted">{advice.planSummary}</p>
        </div>
        {advice.items.map(({ index, item, state }) => (
          <Suggestion key={index} forDate={advice.forDate} index={index} item={item} saved={state} demo={demo} />
        ))}
      </div>
    </Panel>
  );
}

function Suggestion({
  forDate,
  index,
  item,
  saved,
  demo,
}: {
  forDate: string;
  index: number;
  item: AdviceItem;
  saved: AdviceState;
  demo: boolean;
}) {
  const [state, setState] = useState(saved);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const tip = item.type === "improvement";
  const name = tip ? item.tip : item.from.name;

  function decide(action: AdviceAction) {
    setError(null);
    startTransition(async () => {
      try {
        const result = await decideLiftingAdvice({ forDate, item: index, action });
        if (!result.ok) return setError(result.message);
        // An undo that comes too late leaves the change in place: say why, and keep it as applied.
        if (result.state === "stale" && action === "undo") return setError("You've changed this exercise since, so it was left as it is.");
        setState(result.state);
      } catch {
        setError("Couldn't save. Please try again.");
      }
    });
  }

  // Applied or skipped: one quiet line, with a way back.
  if (state === "applied" || state === "skipped") {
    return (
      <div className="px-4 py-2">
        <div className="flex min-h-11 items-center gap-3">
          <Icon name={state === "applied" ? "check" : "x"} size={18} className={`shrink-0 ${state === "applied" ? "text-accent-ink" : "text-muted"}`} />
          <div className="min-w-0 flex-1" role="status">
            <p className="text-base font-medium">{name}</p>
            <p className="font-mono text-xs text-muted">
              {state === "skipped" ? "skipped" : tip ? "noted" : `applied · now ${describe(item.to, item.type === "alternative")}`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => decide("undo")}
            disabled={pending}
            aria-label={`Undo: ${name}`}
            className="min-h-11 px-2 text-sm font-medium text-accent-ink active:opacity-70 disabled:opacity-60"
          >
            Undo
          </button>
        </div>
        <Problem message={error} />
      </div>
    );
  }

  return (
    <div className="space-y-1.5 px-4 py-3">
      <p className="font-mono text-xs text-accent-ink">
        {item.type}
        {item.weekday !== null && ` · ${DAYS[item.weekday - 1]}`}
      </p>
      {tip ? (
        <p className="text-base font-medium">{item.tip}</p>
      ) : (
        <>
          {item.type === "adjustment" && <p className="text-base font-medium">{item.from.name}</p>}
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-sm">
            <span className="text-muted">
              <span className="sr-only">Now: </span>
              {describe(item.from, item.type === "alternative")}
            </span>
            <span aria-hidden="true">→</span>
            <span className="rounded-md border border-accent/40 bg-accent/15 px-1.5 py-0.5 text-accent-ink">
              <span className="sr-only">Suggested: </span>
              {describe(item.to, item.type === "alternative")}
            </span>
          </p>
          <p className="font-mono text-xs text-muted">{basisText(item.basis)}</p>
        </>
      )}
      {item.logReason && (
        <p className="text-sm">
          <span className="text-muted">Your log: </span>
          {item.logReason}
        </p>
      )}
      <p className="text-sm">
        <span className="text-muted">Article: </span>
        {item.articleReason}
      </p>
      <Source source={item.source} />
      {state === "stale" ? (
        <p role="status" className="pt-1 font-mono text-xs text-muted">
          out of date: this exercise has changed since
        </p>
      ) : (
        // The demo account's advice is a sample, so there's nothing to change.
        !demo && (
          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={() => decide("apply")}
              disabled={pending}
              aria-label={`${tip ? "Got it" : "Apply"}: ${name}`}
              className={`min-h-11 rounded-xl px-5 text-sm font-medium active:opacity-70 disabled:opacity-60 ${
                tip ? "border border-border" : "bg-foreground text-background"
              }`}
            >
              {tip ? "Got it" : "Apply"}
            </button>
            <button
              type="button"
              onClick={() => decide("skip")}
              disabled={pending}
              aria-label={`Skip: ${name}`}
              className="min-h-11 rounded-xl border border-border px-5 text-sm font-medium active:opacity-70 disabled:opacity-60"
            >
              Skip
            </button>
          </div>
        )
      )}
      <Problem message={error} />
    </div>
  );
}

/** The article behind a suggestion. Links are only ever on the coach's fixed list of sites
 * (parseLiftingAdvice), or the one you saved with your own upload, which may have none. */
function Source({ source }: { source: AdviceSource }) {
  const box = "flex min-h-11 items-center justify-between gap-3 rounded-lg border border-border bg-card-2 px-3 py-1.5";
  const words = (
    <span className="min-w-0">
      <span className="block text-sm">{source.title}</span>
      <span className="block font-mono text-xs text-muted">{source.source}</span>
    </span>
  );
  if (!source.url) return <div className={box}>{words}</div>;
  return (
    <a href={source.url} target="_blank" rel="noopener noreferrer" className={`${box} active:opacity-70`}>
      {words}
      <Icon name="external" size={18} className="shrink-0 text-accent-ink" />
    </a>
  );
}

/** A swap shows the exercise's name; an adjustment shows its sets and reps ("not set" when there are none). */
function describe(target: AdviceTarget, swap: boolean): string {
  return swap ? target.name : formatSetsReps(target.sets, target.rep_min, target.rep_max) || "not set";
}

function Problem({ message }: { message: string | null }) {
  return message ? (
    <p role="alert" className="text-sm text-danger">
      {message}
    </p>
  ) : null;
}
