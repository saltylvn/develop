"use client";

import PlannedActivity, { PlanItLink } from "@/components/PlannedActivity";
import { setPlannedCardioDone } from "@/app/(tabs)/workouts/cardio-actions";
import { CARDIO } from "@/lib/cardio";
import { planAmount, type CardioPlan } from "@/lib/cardioPlan";

// The day's planned cardio, set ahead of time on Edit plan. No plan yet: a link to plan one.
export default function PlannedCardio({
  date,
  plan,
  completed,
  editHref,
}: {
  date: string;
  plan: CardioPlan | null;
  completed: boolean; // a log of the planned activity is already there for this day
  editHref: string; // this day's editor on Edit plan
}) {
  if (!plan) return <PlanItLink href={editHref}>Plan this day&apos;s cardio</PlanItLink>;
  return (
    <PlannedActivity
      icon={plan.kind}
      name={CARDIO[plan.kind].label}
      amount={planAmount(plan)}
      completed={completed}
      save={(done) => setPlannedCardioDone({ date, done })}
    />
  );
}
