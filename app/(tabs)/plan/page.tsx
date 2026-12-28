import { redirect } from "next/navigation";
import GoToToday from "@/components/GoToToday";
import PlanPicks from "@/components/PlanPicks";
import PlanSeen from "@/components/PlanSeen";
import Icon from "@/components/Icon";
import { PageHead, Panel, Stripe } from "@/components/ui";
import WeekSetup from "@/components/WeekSetup";
import { demoPlans } from "@/lib/coach";
import { formatPageDate, formatShortDate, isValidDateKey } from "@/lib/dates";
import { isDemoEmail } from "@/lib/demo";
import { createClient } from "@/lib/supabase/server";
import { weekPlanPath } from "@/lib/workouts/plan";
import { loadCoachPlans } from "@/lib/workouts/queries";
import { loadWorkoutDays } from "@/lib/workouts/seed";

// The Plan tab: your week (which days you lift and do cardio) on top, then the workout plans
// your coach found for you to consider. The newest set is open at
// the top; the earlier ones are folded up underneath (tap one to open it). The coach (the Raspberry
// Pi agent) looks for new ones on Wednesdays and Sundays; the app only reads and shows them.
export default async function PlanPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const { date } = await searchParams;
  // No date in the address? Let the phone work out "today" and jump there.
  if (!date || !isValidDateKey(date)) return <GoToToday to="/plan" />;

  const supabase = await createClient();
  // getClaims reads the signed login token (no network trip): who you are, and whether it's the demo.
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims.sub) redirect("/login");
  // The demo account never gets real plans from the coach, so it shows fixed samples.
  const demo = isDemoEmail(data.claims.email, process.env.DEMO_EMAIL);
  // Your week's days and the coach's picks, in one trip to the database.
  const [days, plans] = await Promise.all([
    loadWorkoutDays(supabase, data.claims.sub),
    demo ? demoPlans(date) : loadCoachPlans(supabase, date),
  ]);
  const [latest, ...earlier] = plans;

  return (
    <div className="space-y-4">
      <header className="space-y-4">
        <Stripe label="Plan" />
        <PageHead title="Plan" sub={formatPageDate(date)} />
      </header>

      {/* Your week: which days are lifting and cardio days (the rest are rest days), with a link to
          each day's exercises. Set here, shown on the Fitness calendar. */}
      <section aria-labelledby="your-week" className="space-y-2">
        <h2 id="your-week" className="eyebrow px-1">
          Your week
        </h2>
        <WeekSetup days={days} editPlanHref={weekPlanPath(date)} />
      </section>

      {!latest ? (
        <section className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted">
          No plans from your coach yet. New ones arrive on Wednesdays and Sundays.
        </section>
      ) : (
        <>
          {/* Remember, on this phone, that you've seen these (clears the dot on the tab bar). */}
          {!demo && <PlanSeen latest={latest.forDate} />}

          <Panel
            title="Coach picks"
            icon="plan"
            action={
              <span className="font-mono text-xs text-muted">
                {demo ? "sample" : "latest"} · {formatShortDate(latest.forDate)}
              </span>
            }
          >
            <PlanPicks saved={latest} demo={demo} />
          </Panel>

          {earlier.length > 0 && (
            <section aria-labelledby="earlier-plans" className="space-y-2">
              <h2 id="earlier-plans" className="eyebrow px-1">
                Earlier
              </h2>
              {earlier.map((plan) => (
                // <details> is the browser's own fold-up box: tap the top line to open or close it.
                <details key={plan.forDate} className="group overflow-hidden rounded-2xl bg-card">
                  <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 py-2 active:opacity-70 [&::-webkit-details-marker]:hidden">
                    <span className="min-w-0">
                      <span className="block truncate text-base font-medium">{plan.note.headline}</span>
                      <span className="block font-mono text-xs text-muted">{formatShortDate(plan.forDate)}</span>
                    </span>
                    <Icon name="chevronDown" size={18} className="shrink-0 text-muted transition-transform group-open:rotate-180" />
                  </summary>
                  <div className="border-t border-border">
                    <PlanPicks saved={plan} demo={demo} headline={false} />
                  </div>
                </details>
              ))}
            </section>
          )}
          <p className="px-1 font-mono text-xs text-muted">new picks on wednesdays and sundays</p>
        </>
      )}
    </div>
  );
}
