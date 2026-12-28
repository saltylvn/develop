"use client";

import { useEffect, useRef, type ReactNode } from "react";
import Icon, { type IconName } from "@/components/Icon";
import { Tile } from "@/components/ui";

// One fold-up section on Settings: an icon, its name and a short line saying what's set, and the form
// inside. It's the browser's own <details>, so it works with a keyboard and screen readers. A link
// to something in it ("/settings#weight-goal" from the Weight tab) opens it and scrolls there.
export default function SettingsSection({
  id,
  icon,
  title,
  sub,
  children,
}: {
  id: string;
  icon: IconName;
  title: string;
  sub: string;
  children: ReactNode;
}) {
  const box = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const wanted = document.getElementById(window.location.hash.slice(1));
    if (!box.current || !wanted || !box.current.contains(wanted)) return;
    box.current.open = true;
    wanted.scrollIntoView(); // scroll-mt on the target keeps it clear of the top bar
  }, []);

  return (
    // Some browsers open the section themselves for such a link, before React starts; that's fine.
    <details ref={box} id={id} suppressHydrationWarning className="group scroll-mt-24">
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-2 active:opacity-70 [&::-webkit-details-marker]:hidden">
        <Tile icon={icon} />
        <span className="min-w-0 flex-1">
          <span className="block text-base font-medium">{title}</span>
          <span className="block truncate font-mono text-xs text-muted">{sub}</span>
        </span>
        <Icon name="chevronDown" size={18} className="shrink-0 text-muted transition-transform group-open:rotate-180" />
      </summary>
      <div className="border-t border-border p-4">{children}</div>
    </details>
  );
}
