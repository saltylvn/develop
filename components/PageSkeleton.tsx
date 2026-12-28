import { PageHead, Stripe } from "@/components/ui";

// What a tab shows the instant you tap it, while its data loads: the page's stripe and title, and grey
// placeholder cards. Used by each tab's loading.tsx, which Next.js also fetches ahead of
// time, so switching tabs responds immediately.
export default function PageSkeleton({ title, cards }: { title: string; cards: number[] }) {
  return (
    <div className="space-y-4" aria-busy="true" aria-label={`Loading ${title}`}>
      <div className="space-y-4">
        <Stripe label={title} />
        <PageHead title={title} />
      </div>
      {cards.map((height, i) => (
        <div key={i} className="animate-pulse rounded-2xl bg-card" style={{ height }} />
      ))}
    </div>
  );
}
