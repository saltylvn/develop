import CoachRate from "@/components/CoachRate";
import Icon from "@/components/Icon";
import { allowedLink, type Saved, type WorkoutsNote } from "@/lib/coach";

// One set of plans from your coach, on the Plan tab, as rows inside a card: how they'd fit your week,
// then each plan (its title, linked to the article; where it's from; what it is; why it suits you),
// then thumbs up / down for the set. The only links are the ones on the coach's fixed list of
// fitness sites (checked in the database and again here); anything else shows as plain text.
export default function PlanPicks({
  saved,
  demo,
  headline = true,
}: {
  saved: Saved<WorkoutsNote>;
  demo: boolean;
  headline?: boolean; // false when the fold-up line above already shows it
}) {
  const { plan_summary, picks } = saved.note;
  return (
    <div className="divide-y divide-border">
      <div className="px-4 py-2.5">
        {headline && <h3 className="text-base font-medium">{saved.note.headline}</h3>}
        <p className="text-sm text-muted">{plan_summary}</p>
      </div>
      <ol className="divide-y divide-border">
        {picks.map((pick, i) => (
          <li key={i} className="px-4 py-2.5">
            {allowedLink(pick.url) ? (
              <a
                href={pick.url}
                target="_blank"
                rel="noopener noreferrer"
                // min-h-11 = at least 44px tall, so the title is easy to tap
                className="flex min-h-11 items-center justify-between gap-3 active:opacity-70"
              >
                <PickTitle title={pick.title} source={pick.source} />
                <Icon name="external" size={18} className="shrink-0 text-accent-ink" />
              </a>
            ) : (
              <div className="flex min-h-11 items-center">
                <PickTitle title={pick.title} source={pick.source} />
              </div>
            )}
            <p className="mt-1 text-sm">{pick.summary}</p>
            {pick.why && <p className="text-sm text-muted">{pick.why}</p>}
          </li>
        ))}
      </ol>
      {/* The demo account's plans are samples, so there's nothing to rate. */}
      {!demo && (
        <div className="px-4 py-2">
          <CoachRate kind="workouts" forDate={saved.forDate} current={saved.feedback} />
        </div>
      )}
    </div>
  );
}

function PickTitle({ title, source }: { title: string; source: string }) {
  return (
    <span className="min-w-0">
      <span className="block text-base font-medium">{title}</span>
      <span className="block font-mono text-xs text-muted">{source}</span>
    </span>
  );
}
