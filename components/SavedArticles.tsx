"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { loadArticleText, removeArticle, removeArticleExercise } from "@/app/(tabs)/plan/article-actions";
import AddToPlan from "@/components/AddToPlan";
import Icon from "@/components/Icon";
import RemoveSheet from "@/components/RemoveSheet";
import { Panel } from "@/components/ui";
import { formatShortDate } from "@/lib/dates";
import { siteName, type ArticleExercise, type SavedArticle } from "@/lib/savedArticles";
import { formatSetsReps } from "@/lib/workouts/plan";

const COACH_STOPS = "Your coach drops it from its library the next time it runs. Advice it already wrote stays.";

// Everything you've uploaded, newest first with its date, each folded up. Opening one shows all that
// was kept: its exercises, its link, and its text. From there you can add exercises to your plan, or
// remove one exercise or the whole upload (always in two steps).
export default function SavedArticles({ articles, editPlanHref }: { articles: SavedArticle[] | "failed"; editPlanHref: string }) {
  if (articles !== "failed" && articles.length === 0) return null;
  return (
    <Panel title="Your uploads" icon="plan" action={<span className="font-mono text-xs text-muted">{articles === "failed" ? "" : `${articles.length} saved`}</span>}>
      {articles === "failed" ? (
        <p className="px-4 py-3 text-sm text-muted">Couldn&apos;t load your uploads. Reload the page to try again.</p>
      ) : (
        <div className="divide-y divide-border">
          {articles.map((article) => (
            <Article key={article.id} article={article} editPlanHref={editPlanHref} />
          ))}
        </div>
      )}
    </Panel>
  );
}

function Article({ article, editPlanHref }: { article: SavedArticle; editPlanHref: string }) {
  const [text, setText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [addedTo, setAddedTo] = useState<string | null>(null);
  const [removing, setRemoving] = useState<ArticleExercise | "all" | null>(null);
  const [pending, startTransition] = useTransition();
  const { exercises, url } = article;
  const line = [
    siteName(url),
    formatShortDate(article.savedOn),
    exercises.length > 0 && `${exercises.length} ${exercises.length === 1 ? "exercise" : "exercises"}`,
  ].filter(Boolean);

  function showText() {
    setError(null);
    startTransition(async () => {
      const result = await loadArticleText(article.id).catch(() => ({ ok: false as const }));
      if (result.ok) setText(result.body);
      else setError("Couldn't load the text. Please try again.");
    });
  }

  return (
    // <details> is the browser's own fold-up box: tap the top line to open or close it.
    <details className="group">
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 py-2 active:opacity-70 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0">
          <span className="block truncate text-base font-medium">{article.title}</span>
          <span className="block truncate font-mono text-xs text-muted">{line.join(" · ")}</span>
        </span>
        <Icon name="chevronDown" size={18} className="shrink-0 text-muted transition-transform group-open:rotate-180" />
      </summary>
      <div className="space-y-2 px-4 pb-3">
        <p className="text-xs text-muted">
          Saved {formatShortDate(article.savedOn)}. Kept: the title, {url ? "the link, " : ""}the exercises below and the text, which your coach reads first. A PDF itself is never kept.
        </p>
        {exercises.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setAddedTo(null);
              setAdding(true);
            }}
            className="min-h-12 w-full rounded-lg border border-border-strong text-base font-semibold active:opacity-70"
          >
            Add to my plan
          </button>
        )}
        {addedTo && (
          <p role="status" className="flex items-center gap-1.5 text-sm">
            <Icon name="check" size={16} className="text-accent-ink" /> Added to {addedTo}.
            <Link href={editPlanHref} className="flex min-h-11 items-center font-medium text-accent-ink">
              Edit plan
            </Link>
          </p>
        )}
        {exercises.length > 0 && (
          <ul className="divide-y divide-border rounded-lg border border-border px-3">
            {exercises.map((exercise, i) => (
              <li key={i} className="flex min-h-11 items-center gap-3">
                <span className="min-w-0 flex-1 text-sm">{exercise.name}</span>
                <span className="shrink-0 font-mono text-xs text-muted">{formatSetsReps(exercise.sets, exercise.rep_min, exercise.rep_max)}</span>
                <button
                  type="button"
                  onClick={() => setRemoving(exercise)}
                  aria-label={`Remove ${exercise.name}`}
                  className="-mr-3 flex h-11 w-11 shrink-0 items-center justify-center text-muted active:opacity-70"
                >
                  <Icon name="x" size={16} />
                </button>
              </li>
            ))}
          </ul>
        )}
        {/* Plain text, never HTML, so nothing in a pasted article can become a link or markup. */}
        {text !== null && <p className="max-h-96 overflow-y-auto whitespace-pre-wrap break-words text-sm">{text}</p>}
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-x-5 text-sm font-medium">
          <button
            type="button"
            onClick={() => (text === null ? showText() : setText(null))}
            disabled={pending}
            className="min-h-11 text-accent-ink active:opacity-70 disabled:opacity-60"
          >
            {text === null ? "Show text" : "Hide text"}
          </button>
          {url && (
            <a href={url} target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center gap-1.5 text-accent-ink active:opacity-70">
              Open article <Icon name="external" size={16} />
            </a>
          )}
          <button type="button" onClick={() => setRemoving("all")} disabled={pending} className="ml-auto min-h-11 text-danger active:opacity-70 disabled:opacity-60">
            Remove
          </button>
        </div>
      </div>
      {adding && (
        <AddToPlan
          article={article}
          onClose={() => setAdding(false)}
          onAdded={(day) => {
            setAdding(false);
            setAddedTo(day);
          }}
        />
      )}
      {removing === "all" && (
        <RemoveSheet
          title={`Remove “${article.title}”?`}
          goes={[
            `Its text${exercises.length > 0 ? ` and ${exercises.length} ${exercises.length === 1 ? "exercise" : "exercises"}` : ""} will be deleted. This can't be undone.`,
            "Exercises you already added to your plan stay there.",
            COACH_STOPS,
          ]}
          button="Yes, remove this upload"
          onRemove={() => removeArticle(article.id)}
          onClose={() => setRemoving(null)}
        />
      )}
      {removing && removing !== "all" && (
        <RemoveSheet
          title={`Remove ${removing.name}?`}
          goes={[
            `It comes off this upload's list, and its how-to comes out of the text of “${article.title}”. This can't be undone.`,
            "The rest of the upload stays, and so does your plan.",
            COACH_STOPS,
          ]}
          button="Yes, remove this exercise"
          onRemove={async () => {
            const result = await removeArticleExercise(article.id, removing.name);
            if (result.ok) setText(null); // the text changed: load it again when asked
            return result;
          }}
          onClose={() => setRemoving(null)}
        />
      )}
    </details>
  );
}
