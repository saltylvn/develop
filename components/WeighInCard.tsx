"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import BottomSheet from "@/components/BottomSheet";
import { Tile } from "@/components/ui";
import WheelPicker from "@/components/WheelPicker";
import { deleteWeight, saveWeight } from "@/app/(tabs)/weight/actions";
import { formatDayNumber, formatShortMonth } from "@/lib/dates";
import {
  DEFAULT_WEIGHT_LB,
  formatWeightLb,
  joinWeight,
  splitWeight,
  TENTH_OPTIONS,
  WHOLE_POUND_OPTIONS,
} from "@/lib/weight";
import type { WeighIn } from "@/lib/weightPlan";

// Today's weigh-in on the Weight tab: one row with your last number and a "Weigh in" button
// (once you've weighed in: a sand check, the number, Remove and Change). Tapping the button slides up a log window with the pounds and tenths wheels and a
// Save button (the numbers stay out of sight until you weigh in). Saving again the same day
// just changes the number.
export default function WeighInCard({
  date,
  latest,
  fallback,
}: {
  date: string;
  latest: WeighIn | null; // your latest weigh-in on or before this date
  fallback: number | null; // where the wheels start before your first weigh-in (your start or target)
}) {
  const router = useRouter();
  const saved = latest?.date === date ? latest.pounds : null; // this day's weigh-in, if any
  const start = splitWeight(latest?.pounds ?? fallback ?? DEFAULT_WEIGHT_LB);
  const [whole, setWhole] = useState(start.whole);
  const [tenth, setTenth] = useState(start.tenth);
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const picked = joinWeight(whole, tenth);
  const unchanged = saved !== null && picked === saved;

  function openSheet() {
    // Start the wheels on today's weigh-in, else your last one (or your start / target).
    const from = splitWeight(saved ?? latest?.pounds ?? fallback ?? DEFAULT_WEIGHT_LB);
    setWhole(from.whole);
    setTenth(from.tenth);
    setMessage(null);
    setOpen(true);
  }

  function run(action: () => ReturnType<typeof saveWeight>, done: string) {
    setMessage(null);
    startTransition(async () => {
      const result = await action();
      if (result.ok) {
        setOpen(false);
        setMessage({ ok: true, text: done });
        router.refresh();
      } else setMessage({ ok: false, text: result.message });
    });
  }

  return (
    <section aria-label="Weigh-in" className="rounded-2xl bg-card px-4 py-2.5">
      {/* One row: what it is and your last number on the left, the one main button on the right. */}
      <div className="flex items-center gap-3">
        <Tile icon={saved !== null ? "check" : "weight"} done={saved !== null} />
        <div className="min-w-0 flex-1">
          <p className="text-base font-medium">{saved !== null ? "Weighed in" : "Weigh in"}</p>
          <p className="truncate font-mono text-xs text-muted">
            {saved !== null
              ? `${formatWeightLb(saved)} lb`
              : latest
                ? `last: ${formatWeightLb(latest.pounds)} lb, ${formatShortMonth(latest.date)} ${formatDayNumber(latest.date)}`
                : "no weigh-ins yet"}
          </p>
        </div>
        {saved !== null && (
          <button
            type="button"
            onClick={() => run(() => deleteWeight(date), "Removed.")}
            disabled={pending}
            className="min-h-11 shrink-0 px-1 text-sm font-medium text-danger active:opacity-70 disabled:opacity-60"
          >
            Remove
          </button>
        )}
        {/* Black until you've weighed in (the one thing to do here); an outline once it's done. */}
        <button
          type="button"
          onClick={openSheet}
          className={`min-h-11 shrink-0 rounded-lg px-4 text-sm font-medium active:opacity-80 ${
            saved !== null ? "border border-border-strong" : "bg-primary text-on-primary"
          }`}
        >
          {saved !== null ? "Change" : "Weigh in"}
        </button>
      </div>

      {message && !open && (
        <p role={message.ok ? "status" : "alert"} className={`pt-1 text-center text-xs ${message.ok ? "text-accent-ink" : "text-danger"}`}>
          {message.text}
        </p>
      )}

      <BottomSheet open={open} onClose={() => setOpen(false)} label="Weigh in">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-xl font-semibold">Weigh in</h2>
            <p className="font-mono text-xs text-muted">
              {formatShortMonth(date)} {formatDayNumber(date)}
              {latest && saved === null && ` · last ${formatWeightLb(latest.pounds)} lb`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="min-h-11 shrink-0 rounded-xl px-3 text-base font-semibold text-accent-ink active:opacity-70"
          >
            Cancel
          </button>
        </div>

        {/* Pounds and tenths wheels. */}
        <div className="flex gap-2">
          <WheelPicker label="Pounds" options={WHOLE_POUND_OPTIONS} value={whole} onChange={setWhole} format={(n) => `${n} lb`} />
          <WheelPicker label="Tenths" options={TENTH_OPTIONS} value={tenth} onChange={setTenth} format={(n) => `.${n}`} />
        </div>

        {message && !message.ok && (
          <p role="alert" className="text-sm text-danger">
            {message.text}
          </p>
        )}

        <button
          type="button"
          onClick={() => run(() => saveWeight({ date, weight: picked }), "Saved.")}
          disabled={pending || unchanged}
          className="min-h-14 w-full rounded-lg bg-primary text-base font-semibold text-on-primary active:opacity-80 disabled:opacity-50"
        >
          {pending ? "Saving…" : unchanged ? "✓ Saved" : `Save ${formatWeightLb(picked)} lb`}
        </button>
      </BottomSheet>
    </section>
  );
}
