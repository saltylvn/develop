"use client";

import { useState, useTransition } from "react";
import { loadArticleText, removeArticle } from "@/app/(tabs)/plan/article-actions";
import Icon from "@/components/Icon";
import { Panel } from "@/components/ui";
import { formatShortDate } from "@/lib/dates";
import { siteName, type SavedArticle } from "@/lib/savedArticles";
import { formatSetsReps } from "@/lib/workouts/plan";

// The articles you've uploaded, newest first, each folded up. Opening one shows its exercises, a
// link back to the page it came from, and the text you pasted.
export default function SavedArticles({ articles }: { articles: SavedArticle[] | "failed" }) {
  if (articles !== "failed" && articles.length === 0) return null;
  return (
    <Panel title="Your articles" icon="plan" action={<span className="font-mono text-xs text-muted">added by you</span>}>
      {articles === "failed" ? (
        <p className="px-4 py-3 text-sm text-muted">Couldn&apos;t load your articles. Reload the page to try again.</p>
      ) : (
        <div className="divide-y divide-border">
          {articles.map((article) => (
            <Article key={article.id} article={article} />
          ))}
        </div>
      )}
    </Panel>
  );
}

function Article({ article }: { article: SavedArticle }) {
  const [text, setText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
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

  function remove() {
    if (!window.confirm(`Remove "${article.title}"? This can't be undone.`)) return;
    setError(null);
    startTransition(async () => {
      const result = await removeArticle(article.id).catch(() => ({ ok: false as const, message: "Couldn't remove it. Please try again." }));
      if (!result.ok) setError(result.message);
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
        {exercises.length > 0 && (
          <ul className="divide-y divide-border rounded-lg border border-border px-3">
            {exercises.map((exercise, i) => (
              <li key={i} className="flex min-h-9 items-center justify-between gap-3 py-1">
                <span className="min-w-0 text-sm">{exercise.name}</span>
                <span className="shrink-0 font-mono text-xs text-muted">{formatSetsReps(exercise.sets, exercise.rep_min, exercise.rep_max)}</span>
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
          <button type="button" onClick={remove} disabled={pending} className="ml-auto min-h-11 text-danger active:opacity-70 disabled:opacity-60">
            Remove
          </button>
        </div>
      </div>
    </details>
  );
}
