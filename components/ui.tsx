import type { ReactNode } from "react";
import Icon, { type IconName } from "@/components/Icon";

// The small building blocks every page is made of, in the style of Atlas and Beacon:
// a stripe that names the page, a page head, titled panels, icon tiles and a row of numbers.
// They only arrange things; what a page shows and loads stays in the page.

/** The line at the top of a page: a short coral bar (you are here), the page's name in mono capitals, a hairline. */
export function Stripe({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-2.5">
      <span aria-hidden="true" className="h-1 w-7 rounded-full bg-now" />
      <span className="eyebrow">{label}</span>
      <span aria-hidden="true" className="h-px flex-1 bg-border" />
    </div>
  );
}

/** The page's title, a quiet line under it, and at most one thing on the right. */
export function PageHead({ title, sub, action }: { title: string; sub?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold">{title}</h1>
        {sub && <p className="mt-0.5 font-mono text-xs text-muted">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

/** A card with a title bar: an icon, the title, and an optional link or note on the right. */
export function Panel({
  title,
  icon,
  action,
  children,
}: {
  title: string;
  icon: IconName;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-label={title} className="overflow-hidden rounded-2xl bg-card">
      <div className="flex min-h-11 items-center gap-2 border-b border-border px-4">
        <Icon name={icon} size={18} className="shrink-0 text-muted" />
        <h2 className="text-base font-medium">{title}</h2>
        {action && <div className="ml-auto">{action}</div>}
      </div>
      {children}
    </section>
  );
}

/** A small square with an icon, at the start of a row. Sand once the thing is done. */
export function Tile({ icon, done = false }: { icon: IconName; done?: boolean }) {
  return (
    <span
      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
        done ? "border-accent/40 bg-accent/15 text-accent-ink" : "border-border bg-card-2 text-foreground"
      }`}
    >
      <Icon name={icon} size={18} />
    </span>
  );
}

/** Numbers side by side with hairlines between them: the number in the heading font, its label in mono. */
export function Stats({ items }: { items: { label: string; value: string; strong?: boolean }[] }) {
  return (
    <dl className="grid auto-cols-fr grid-flow-col divide-x divide-border">
      {items.map(({ label, value, strong }) => (
        // column-reverse: the number is shown first, but a screen reader hears the label first.
        <div key={label} className="flex min-w-0 flex-col-reverse px-3 py-2.5">
          <dt className="truncate font-mono text-[11px] text-muted">{label}</dt>
          <dd className={`font-display tabular-nums ${strong ? "text-xl font-semibold" : "text-lg font-medium"}`}>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
