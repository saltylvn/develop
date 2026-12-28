import Link from "next/link";
import GoToToday from "@/components/GoToToday";
import { Tile } from "@/components/ui";
import { formatFullDate, isValidDateKey } from "@/lib/dates";

const cardClass =
  "flex min-h-16 w-full items-center gap-3 rounded-2xl bg-card px-4 py-3 text-left active:opacity-80";

export default async function AddFoodPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const { date } = await searchParams;
  if (!date || !isValidDateKey(date)) return <GoToToday to="/food/add" />;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">Log food</h1>
        <p className="text-sm text-muted">for {formatFullDate(date)}</p>
      </div>

      <div className="space-y-3">
        <Link href={`/food/saved?date=${date}`} className={cardClass}>
          <Tile icon="star" />
          <span>
            <span className="block text-base font-medium">Saved foods</span>
            <span className="block text-sm text-muted">Pick something you&apos;ve logged before</span>
          </span>
        </Link>

        <Link href={`/food/photo?date=${date}`} className={cardClass}>
          <Tile icon="camera" />
          <span>
            <span className="block text-base font-medium">Take a picture</span>
            <span className="block text-sm text-muted">AI estimates the calories and macros</span>
          </span>
        </Link>

        <Link href={`/food/describe?date=${date}`} className={cardClass}>
          <Tile icon="pencil" />
          <span>
            <span className="block text-base font-medium">Describe your food</span>
            <span className="block text-sm text-muted">Type it and AI estimates the numbers</span>
          </span>
        </Link>
      </div>

      <Link
        href={`/food/new?date=${date}`}
        className="flex min-h-12 items-center justify-center rounded-xl border border-border text-base font-medium active:opacity-80"
      >
        Enter calories manually
      </Link>

      <Link
        href={`/food?date=${date}`}
        className="flex min-h-12 items-center justify-center text-base text-muted active:opacity-70"
      >
        Cancel
      </Link>
    </div>
  );
}
