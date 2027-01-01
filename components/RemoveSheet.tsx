"use client";

import { useState, useTransition } from "react";
import BottomSheet from "@/components/BottomSheet";
import type { ActionResult } from "@/lib/actionResult";

// The second step before anything you uploaded is removed: it names exactly what goes, and what stays.
// The first tap ("Remove") only opens this; nothing is removed until you tap the button here.
export default function RemoveSheet({
  title,
  goes,
  button,
  onRemove,
  onClose,
}: {
  title: string;
  goes: string[];
  button: string;
  onRemove: () => Promise<ActionResult>;
  onClose: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function remove() {
    setError(null);
    startTransition(async () => {
      const result = await onRemove().catch(() => ({ ok: false as const, message: "Couldn't remove it. Please try again." }));
      if (result.ok) onClose();
      else setError(result.message);
    });
  }

  return (
    <BottomSheet open onClose={onClose} label={title}>
      <h2 className="text-xl font-semibold break-words">{title}</h2>
      <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted">
        {goes.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      {/* Keeping it is the big, easy button; removing takes a deliberate reach. */}
      <div className="space-y-2">
        <button type="button" onClick={onClose} className="min-h-14 w-full rounded-lg bg-primary text-base font-semibold text-on-primary active:opacity-80">
          Keep it
        </button>
        <button
          type="button"
          onClick={remove}
          disabled={pending}
          className="min-h-12 w-full rounded-lg border border-border-strong text-base font-semibold text-danger active:opacity-70 disabled:opacity-60"
        >
          {pending ? "Removing…" : button}
        </button>
      </div>
    </BottomSheet>
  );
}
