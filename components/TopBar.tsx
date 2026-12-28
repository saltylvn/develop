import Link from "next/link";
import AppMark from "@/components/AppMark";
import CoachButton from "@/components/CoachButton";
import Icon from "@/components/Icon";

// The bar at the top of every page, set the way Atlas sets its own: the mark and the name on the
// left, then the coach and Settings as plain line icons. It stays put as the page scrolls.
// pt = room for the iPhone notch.
export default function TopBar() {
  return (
    <header className="sticky top-0 z-20 border-b border-border bg-background/90 pt-[env(safe-area-inset-top)] backdrop-blur">
      <div className="mx-auto flex max-w-md items-center justify-between pl-4 pr-1.5">
        <Link href="/workouts" className="flex min-h-11 items-center gap-2 active:opacity-70">
          <AppMark size={26} />
          <span className="font-display font-semibold">Develop</span>
        </Link>
        <div className="flex items-center">
          <CoachButton />
          <Link
            href="/settings"
            aria-label="Settings"
            className="flex h-11 w-11 items-center justify-center rounded-full text-muted active:bg-card"
          >
            <Icon name="settings" />
          </Link>
        </div>
      </div>
    </header>
  );
}
