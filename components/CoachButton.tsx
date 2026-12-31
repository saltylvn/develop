"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { loadCoach } from "@/app/(tabs)/coach-actions";
import CoachRate from "@/components/CoachRate";
import Icon from "@/components/Icon";
import NextStepsList from "@/components/NextStepsList";
import { useToday } from "@/components/useToday";
import {
  EMPTY_TEXT,
  panelView,
  type CoachPanelData,
  type DailyNote,
  type Saved,
  type WeeklyNote,
} from "@/lib/coach";
import { isoWeekday } from "@/lib/dates";
import type { NextSteps } from "@/lib/nextSteps";

// The coach: a line icon in the top bar of every page (components/TopBar.tsx). Tapping it drops
// the coaching window down from the top of the screen: today's note (on Sunday, the weekly review),
// with thumbs up / down and a Hide button. The note loads only when you open it, so pages don't wait on it.
// Notes come from the Raspberry Pi coach and are shown as plain text. The workout plans it finds
// (Wednesdays and Sundays) live on the Plan tab; on those days this window just links to them.
// Under the note is what to do next, worked out from your log (the same steps as on the Plan tab).

export default function CoachButton() {
  const today = useToday();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [panel, setPanel] = useState<CoachPanelData | null>(null);
  const [steps, setSteps] = useState<NextSteps | null>(null);
  const [demo, setDemo] = useState(false);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [showLastWeek, setShowLastWeek] = useState(false);
  const [loading, startLoading] = useTransition();

  function openCoach() {
    setShowLastWeek(false);
    setOpen(true);
    if (today && loadedFor !== today) {
      startLoading(async () => {
        const loaded = await loadCoach(today);
        setPanel(loaded.panel);
        setSteps(loaded.steps);
        setDemo(loaded.demo);
        setLoadedFor(today);
      });
    }
  }

  // Escape hides it; the page behind can't scroll while it's open (like the bottom sheets).
  const closeRef = useRef(() => setOpen(false));
  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && closeRef.current();
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const view = panel && today ? panelView(today, panel, isoWeekday(today)) : null;
  // New plans came in today? Then offer a way over to the Plan tab, where they're shown
  // (not when you're already on it).
  // The steps from your log replace the note's own focuses: one set of recommendations, each with its
  // reasons. The note's focuses only show when there are no steps.
  const ownFocuses = !steps?.steps.length;
  const newPlans = Boolean(today) && (panel?.workouts?.forDate === today || panel?.adviceReady) && !pathname.startsWith("/plan");

  return (
    <>
      {/* 44px to tap: the agent icon (a chip), a plain line icon like Settings beside it. */}
      <button
        type="button"
        onClick={openCoach}
        aria-label="Coach"
        aria-expanded={open}
        className="flex h-11 w-11 items-center justify-center rounded-full text-muted active:bg-card"
      >
        <Icon name="coach" />
      </button>

      {/* Drawn on <body>, not inside the top bar: the bar's blur would otherwise trap this
          full-screen window inside the bar. */}
      {open &&
        createPortal(
        <div
          className="fixed inset-0 z-30 flex items-start bg-black/50"
          onClick={(event) => event.target === event.currentTarget && setOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Coach"
            className="mx-auto max-h-[85dvh] w-full max-w-md space-y-4 overflow-y-auto rounded-b-3xl bg-background p-4 pt-[calc(env(safe-area-inset-top)+1rem)]"
          >
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-xl font-bold">Coach</h2>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="min-h-11 shrink-0 rounded-xl px-3 text-base font-semibold text-accent-ink active:opacity-70"
              >
                Hide
              </button>
            </div>

            {(loading || !view) && <p className="text-sm text-muted">Loading…</p>}
            {!loading && demo && (
              <p className="text-xs text-muted">Sample note: in your own account, a new one arrives each morning.</p>
            )}

            {!loading && newPlans && (
              <Link
                href={`/plan?date=${today}`}
                onClick={() => setOpen(false)}
                className="flex min-h-11 items-center justify-between gap-3 rounded-xl border border-border px-3 text-sm font-semibold active:opacity-70"
              >
                <span>
                  New workout plans today
                </span>
                <span className="shrink-0 text-accent-ink">
                  Open Plan <span aria-hidden="true">›</span>
                </span>
              </Link>
            )}

            {!loading && view?.kind === "weekly" && <WeeklyBody saved={view.review} demo={demo} focuses={ownFocuses} />}
            {!loading && view?.kind === "daily" && !showLastWeek && <DailyBody saved={view.note} demo={demo} focuses={ownFocuses} />}
            {!loading && view?.kind === "empty" && !showLastWeek && <p className="text-sm text-muted">{EMPTY_TEXT}</p>}

            {!loading && view && !showLastWeek && (
              <section aria-label="What to do next" className="space-y-2">
                <h3 className="text-sm font-semibold text-muted">What to do next, from your log</h3>
                <div className="overflow-hidden rounded-2xl bg-card">
                  <NextStepsList data={steps} onNavigate={() => setOpen(false)} />
                </div>
              </section>
            )}

            {!loading && view && view.kind !== "weekly" && view.lastWeek && (
              <>
                {showLastWeek && <WeeklyBody saved={view.lastWeek} demo={demo} focuses />}
                <button
                  type="button"
                  onClick={() => setShowLastWeek((v) => !v)}
                  className="min-h-11 w-full rounded-xl text-sm font-semibold text-accent-ink active:opacity-70"
                >
                  {showLastWeek ? "Back to today" : "Last week's review"}
                </button>
              </>
            )}
          </div>
        </div>,
        document.body,
        )}
    </>
  );
}

function Section({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null;
  return (
    <section className="space-y-1">
      <h3 className="text-sm font-semibold text-muted">{title}</h3>
      {items.length === 1 ? (
        <p className="text-base">{items[0]}</p>
      ) : (
        <ul className="list-disc space-y-1 pl-5 text-base">
          {items.map((item, i) => (
            <li key={i}>{item}</li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Safety({ notes }: { notes: string[] }) {
  if (notes.length === 0) return null;
  return (
    <div role="note" className="space-y-1 rounded-xl border border-border-strong p-3 text-sm">
      {notes.map((n, i) => (
        <p key={i} className="flex gap-2">
          <Icon name="alert" size={18} className="mt-0.5 shrink-0" />
          <span>{n}</span>
        </p>
      ))}
    </div>
  );
}

function DailyBody({ saved, demo, focuses }: { saved: Saved<DailyNote>; demo: boolean; focuses: boolean }) {
  const n = saved.note;
  return (
    <div className="space-y-4">
      <p className="text-lg font-semibold">{n.headline}</p>
      <Safety notes={n.safety} />
      <Section title="Yesterday" items={n.yesterday ? [n.yesterday] : []} />
      <Section title="This week so far" items={n.week_so_far ? [n.week_so_far] : []} />
      {focuses && <Section title="Today's focus" items={n.focuses} />}
      {!demo && <p className="font-mono text-xs text-muted">written this morning from your log up to yesterday</p>}
      {!demo && <CoachRate kind="daily" forDate={saved.forDate} current={saved.feedback} />}
    </div>
  );
}

function WeeklyBody({ saved, demo, focuses }: { saved: Saved<WeeklyNote>; demo: boolean; focuses: boolean }) {
  const n = saved.note;
  return (
    <div className="space-y-4">
      <p className="text-lg font-semibold">{n.headline}</p>
      <Safety notes={n.safety} />
      <Section title="Wins" items={n.wins} />
      <Section title="Trends" items={n.trends} />
      {focuses && <Section title="Next week's focus" items={n.focuses} />}
      {!demo && <CoachRate kind="weekly" forDate={saved.forDate} current={saved.feedback} />}
    </div>
  );
}
