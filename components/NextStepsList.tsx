import Link from "next/link";
import Icon from "@/components/Icon";
import { Tile } from "@/components/ui";
import type { Check, NextStep, NextSteps } from "@/lib/nextSteps";

// "What to do next", on the Plan tab and in the Coach window: up to three steps from your own log
// (lib/nextSteps.ts). Each shows what to do and why; "What's behind this" folds out the numbers,
// the rule and the research. The last line folds out everything that was checked.
export default function NextStepsList({ data, onNavigate }: { data: NextSteps | null; onNavigate?: () => void }) {
  if (!data) return <p className="px-4 py-3 text-sm text-muted">Couldn&apos;t read your log just now. Reload to try again.</p>;
  const { steps, checks } = data;
  const checked = checks.filter((c) => c.status !== "unknown").length;
  return (
    <div className="divide-y divide-border">
      {steps.length === 0 && (
        <p className="px-4 py-3 text-sm">
          {checked === 0 ? "Not enough logged yet to recommend anything." : "Nothing to change right now. Keep going."}
        </p>
      )}
      {steps.length > 0 && (
        <ol className="divide-y divide-border">
          {steps.map((step) => (
            <Step key={step.id} step={step} onNavigate={onNavigate} />
          ))}
        </ol>
      )}
      <Fold label={`What was checked: ${checked} of ${checks.length} had enough data`}>
        <ul className="space-y-2">
          {checks.map((check) => (
            <CheckLine key={check.label} check={check} />
          ))}
        </ul>
      </Fold>
    </div>
  );
}

function Step({ step, onNavigate }: { step: NextStep; onNavigate?: () => void }) {
  return (
    <li>
      <div className="flex gap-3 px-4 pt-3">
        <Tile icon={step.icon} />
        <div className="min-w-0">
          <h3 className="text-base font-medium">{step.action}</h3>
          <p className="text-sm text-muted">{step.because}</p>
        </div>
      </div>
      <Fold label="What's behind this">
        <dl className="space-y-1">
          {step.facts.map((fact) => (
            <div key={fact.label} className="flex justify-between gap-4 text-sm">
              <dt className="text-muted">{fact.label}</dt>
              <dd className="text-right font-mono text-xs leading-5">{fact.value}</dd>
            </div>
          ))}
        </dl>
        <p className="text-sm">
          <span className="text-muted">Rule: </span>
          {step.rule}
        </p>
        {step.source ? (
          <a
            href={step.source.url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-11 items-center justify-between gap-3 rounded-lg border border-border bg-card-2 px-3 py-1.5 text-sm active:opacity-70"
          >
            {step.source.title}
            <Icon name="external" size={18} className="shrink-0 text-accent-ink" />
          </a>
        ) : (
          <p className="text-sm text-muted">This one is a rule of thumb, not from a study.</p>
        )}
        {step.link && (
          <Link href={step.link.href} onClick={onNavigate} className="inline-flex min-h-11 items-center text-sm font-medium text-accent-ink active:opacity-70">
            {step.link.label}
          </Link>
        )}
      </Fold>
    </li>
  );
}

const STATUS = {
  act: { icon: "target", text: "worth a change" },
  ok: { icon: "check", text: "fine" },
  unknown: { icon: "x", text: "not enough data" },
} as const;

function CheckLine({ check }: { check: Check }) {
  const { icon, text } = STATUS[check.status];
  return (
    <li className="flex gap-2 text-sm">
      <Icon name={icon} size={16} className={`mt-0.5 shrink-0 ${check.status === "ok" ? "text-accent-ink" : "text-muted"}`} />
      <span>
        <span className="font-medium">{check.label}</span> <span className="font-mono text-xs text-muted">{text}</span>
        <span className="block text-muted">{check.line}</span>
      </span>
    </li>
  );
}

// <details> is the browser's own fold-up box: tap the line to open or close it.
function Fold({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <details className="group">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 px-4 font-mono text-xs text-muted active:opacity-70 [&::-webkit-details-marker]:hidden">
        {label}
        <Icon name="chevronDown" size={16} className="shrink-0 transition-transform group-open:rotate-180" />
      </summary>
      <div className="space-y-2.5 px-4 pb-3">{children}</div>
    </details>
  );
}
