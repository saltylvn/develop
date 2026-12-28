import Link from "next/link";
import { redirect } from "next/navigation";
import DayTotalsCard from "@/components/DayTotalsCard";
import GoToToday from "@/components/GoToToday";
import Icon from "@/components/Icon";
import NutritionHeader from "@/components/NutritionHeader";
import { Panel } from "@/components/ui";
import WaterTracker from "@/components/WaterTracker";
import { type WeekDay } from "@/components/WeekStrip";
import { isValidDateKey, weekDays } from "@/lib/dates";
import { MEAL_LABELS, MEAL_TYPES, sumEntries, type FoodEntry } from "@/lib/food";
import { getGoalStatus } from "@/lib/goalStatus";
import { createClient } from "@/lib/supabase/server";
import { currentUserId } from "@/lib/actionResult";

const fmt = (n: number) => n.toLocaleString("en-US");

export default async function FoodPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const { date } = await searchParams;
  // No date in the address? Let the phone work out "today" and jump there.
  if (!date || !isValidDateKey(date)) return <GoToToday />;

  const supabase = await createClient();
  const userId = await currentUserId(supabase);
  if (!userId) redirect("/login");

  // Fetch your goal and the whole week's entries at the same time.
  // (One query covers all 7 days: the week strip needs each day's total.)
  const week = weekDays(date);
  const [{ data: profile }, { data: rows }, { data: waterRows }] = await Promise.all([
    supabase
      .from("profiles")
      .select("calorie_goal, protein_goal_g, carb_goal_g, fat_goal_g")
      .eq("id", userId)
      .maybeSingle(),
    supabase
      .from("food_entries")
      .select("id, entry_date, meal_type, name, calories, protein_g, carbs_g, fat_g, source")
      .gte("entry_date", week[0])
      .lte("entry_date", week[6])
      .order("created_at", { ascending: true }),
    // Water logged on this date (each row is one 20 oz bottle).
    supabase.from("water_logs").select("ounces").eq("log_date", date),
  ]);
  const waterTotal = (waterRows ?? []).reduce((sum, row) => sum + Number(row.ounces), 0);

  const goal: number | null = profile?.calorie_goal ?? null;
  const macroGoals = {
    protein: (profile?.protein_goal_g ?? null) as number | null,
    carbs: (profile?.carb_goal_g ?? null) as number | null,
    fat: (profile?.fat_goal_g ?? null) as number | null,
  };
  const weekEntries = (rows ?? []) as FoodEntry[];
  const weekSummary: WeekDay[] = week.map((dateKey) => {
    const dayEntries = weekEntries.filter((e) => e.entry_date === dateKey);
    return {
      dateKey,
      calories: sumEntries(dayEntries).calories,
      hasEntries: dayEntries.length > 0,
    };
  });
  const entries = weekEntries.filter((e) => e.entry_date === date);
  const totals = sumEntries(entries);
  const status = getGoalStatus(totals.calories, goal);

  return (
    <div className="space-y-4">
      <NutritionHeader
        date={date}
        goal={goal}
        week={weekSummary}
        totals={
          <DayTotalsCard
            calories={totals.calories}
            goal={goal}
            status={status}
            macros={[
              { label: "Protein", grams: totals.protein_g, goal: macroGoals.protein },
              { label: "Carbs", grams: totals.carbs_g, goal: macroGoals.carbs },
              { label: "Fat", grams: totals.fat_g, goal: macroGoals.fat },
            ]}
          />
        }
      />

      <WaterTracker date={date} totalOz={waterTotal} />

      <Link
        href={`/food/add?date=${date}`}
        className="flex min-h-12 items-center justify-center gap-1.5 rounded-lg bg-primary text-base font-medium text-on-primary active:opacity-80"
      >
        <Icon name="plus" size={18} /> Log food
      </Link>

      {entries.length === 0 ? (
        <section className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted">
          Nothing logged for this day yet.
        </section>
      ) : (
        MEAL_TYPES.map((meal) => {
          const items = entries.filter((e) => e.meal_type === meal);
          if (items.length === 0) return null;
          const subtotal = items.reduce((sum, e) => sum + e.calories, 0);
          return (
            <Panel
              key={meal}
              title={MEAL_LABELS[meal]}
              icon="food"
              action={<span className="font-mono text-xs text-muted">{fmt(subtotal)} kcal</span>}
            >
              <ul className="divide-y divide-border">
                {items.map((entry) => (
                  <li key={entry.id}>
                    <Link
                      href={`/food/${entry.id}`}
                      className="flex min-h-14 items-center justify-between gap-3 px-4 py-2 active:bg-border"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-base font-medium">{entry.name}</p>
                        <p className="font-mono text-xs text-muted">
                          p {entry.protein_g} · c {entry.carbs_g} · f {entry.fat_g}
                        </p>
                      </div>
                      <span className="shrink-0 font-mono text-sm">{fmt(entry.calories)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Panel>
          );
        })
      )}
    </div>
  );
}
