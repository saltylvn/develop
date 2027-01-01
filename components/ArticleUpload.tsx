"use client";

import { useMemo, useState, useTransition } from "react";
import { saveArticle } from "@/app/(tabs)/plan/article-actions";
import BottomSheet from "@/components/BottomSheet";
import Icon from "@/components/Icon";
import { Tile } from "@/components/ui";
import { findExercises, MAX_BODY, MAX_TITLE } from "@/lib/savedArticles";
import { formatSetsReps } from "@/lib/workouts/plan";

const inputClass = "w-full rounded-xl border border-border bg-background px-3 text-base";
const EMPTY = { title: "", url: "", body: "" };

// "Manually upload data" on the Plan tab, right under your week: paste an article you've read, check
// the exercises DEVELOP found in it, and save. The same idea as adding a job by hand in Atlas.
export default function ArticleUpload({ date }: { date: string }) {
  const [open, setOpen] = useState(false);
  const [fields, setFields] = useState(EMPTY); // kept when the sheet closes, so a stray tap loses nothing
  const [skip, setSkip] = useState<number[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();
  const found = useMemo(() => findExercises(fields.body.slice(0, MAX_BODY).trim()), [fields.body]);
  const kept = found.map((exercise, index) => ({ exercise, index })).filter(({ index }) => !skip.includes(index));

  function change(field: keyof typeof EMPTY, value: string) {
    setFields((now) => ({ ...now, [field]: value }));
    setError(null);
    if (field === "body") setSkip([]); // the list is read afresh from the new text
  }

  function save() {
    setError(null);
    startTransition(async () => {
      try {
        const result = await saveArticle({ ...fields, skip, date });
        if (!result.ok) return setError(result.message);
        setFields(EMPTY);
        setSkip([]);
        setOpen(false);
        setSaved(true);
      } catch {
        setError("Couldn't save. Please try again.");
      }
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setSaved(false);
          setOpen(true);
        }}
        className="flex min-h-14 w-full items-center gap-3 rounded-2xl bg-card px-3 py-2 text-left active:opacity-70"
      >
        <Tile icon="plus" />
        <span className="min-w-0 flex-1">
          <span className="block text-base font-medium">Manually upload data</span>
          <span role="status" className="block font-mono text-xs text-muted">
            {saved ? "saved to your articles" : "paste an article you've read"}
          </span>
        </span>
        <Icon name="chevronRight" size={18} className="shrink-0 text-muted" />
      </button>

      <BottomSheet open={open} onClose={() => setOpen(false)} label="Manually upload data">
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-xl font-semibold">Upload an article</h2>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="min-h-11 shrink-0 rounded-xl px-3 text-base font-semibold text-accent-ink active:opacity-70"
          >
            Close
          </button>
        </div>
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            save();
          }}
        >
          <label className="block space-y-1">
            <span className="text-sm text-muted">Title</span>
            <input
              value={fields.title}
              onChange={(event) => change("title", event.target.value)}
              required
              maxLength={MAX_TITLE}
              autoComplete="off"
              className={`${inputClass} min-h-12`}
            />
          </label>
          <label className="block space-y-1">
            <span className="text-sm text-muted">Link (optional)</span>
            <input
              value={fields.url}
              onChange={(event) => change("url", event.target.value)}
              inputMode="url"
              autoCapitalize="none"
              autoCorrect="off"
              autoComplete="off"
              spellCheck={false}
              placeholder="https://"
              className={`${inputClass} min-h-12`}
            />
          </label>
          <label className="block space-y-1">
            <span className="text-sm text-muted">Article text (copy all of it and paste it here)</span>
            <textarea
              value={fields.body}
              onChange={(event) => change("body", event.target.value)}
              required
              rows={7}
              className={`${inputClass} py-2`}
            />
          </label>

          {fields.body.trim() && (
            <section aria-label="Exercises found" className="rounded-2xl bg-card px-3 py-2">
              <p role="status" className="py-1 font-mono text-xs text-muted">
                {kept.length === 0
                  ? "no sets and reps found · the text is still saved"
                  : `${kept.length} ${kept.length === 1 ? "exercise" : "exercises"} found`}
              </p>
              <ul className="divide-y divide-border">
                {kept.map(({ exercise, index }) => (
                  <li key={index} className="flex min-h-11 items-center gap-3">
                    <span className="min-w-0 flex-1 text-sm">{exercise.name}</span>
                    <span className="font-mono text-xs text-muted">{formatSetsReps(exercise.sets, exercise.rep_min, exercise.rep_max)}</span>
                    <button
                      type="button"
                      onClick={() => setSkip((now) => [...now, index])}
                      aria-label={`Leave out ${exercise.name}`}
                      className="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center text-muted active:opacity-70"
                    >
                      <Icon name="x" size={16} />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {error && (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={pending}
            className="min-h-14 w-full rounded-lg bg-primary text-base font-semibold text-on-primary active:opacity-80 disabled:opacity-60"
          >
            {pending ? "Saving…" : "Save article"}
          </button>
        </form>
      </BottomSheet>
    </>
  );
}
