"use client";

import PlannedActivity, { PlanItLink } from "@/components/PlannedActivity";
import { setRestPlanDone } from "@/app/(tabs)/workouts/cardio-actions";
import { REST_ACTIVITY, REST_LOG_KIND, restPlanAmount, type RestPlan } from "@/lib/restPlan";

// A rest day's planned recovery (a walk, bike ride or yoga), set ahead of time on Edit plan. A walk
// counts toward the weekly walking goal and a ride toward cycling. No plan yet: a link to plan one.
export default function PlannedRest({
  date,
  plan,
  completed,
  editHref,
}: {
  date: string;
  plan: RestPlan | null;
  completed: boolean; // a log of the planned activity is already there for this day
  editHref: string; // this day's editor on Edit plan
}) {
  if (!plan) return <PlanItLink href={editHref}>Plan a walk, bike ride or yoga</PlanItLink>;
  return (
    <PlannedActivity
      icon={REST_LOG_KIND[plan.activity]}
      name={REST_ACTIVITY[plan.activity].label}
      amount={restPlanAmount(plan)}
      completed={completed}
      save={(done) => setRestPlanDone({ date, done })}
    />
  );
}
