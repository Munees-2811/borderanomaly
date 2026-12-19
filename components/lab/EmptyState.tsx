import { Icon, type IconName } from "@/components/ui/Icon";
import { PED2_CATALOG } from "@/lib/dataset";
import type { SourceKind } from "@/lib/types";

const STEPS: readonly { icon: IconName; title: string; text: string }[] = [
  { icon: "layers", title: "Learn routine", text: "PCA + HDBSCAN on normal footage" },
  { icon: "film", title: "Watch footage", text: "Project every 0.8 s window" },
  { icon: "alert", title: "Label outliers", text: "Outside every cluster → −1" },
];

export function EmptyState({ busy, source }: { busy: boolean; source: SourceKind }) {
  return (
    <div className="surface relative flex min-h-[32rem] flex-col items-center justify-center overflow-hidden px-6 py-16 text-center">
      <div className="bg-grid absolute inset-0 opacity-60" aria-hidden="true" />
      <div className="relative flex max-w-xl flex-col items-center">
        <span className="relative flex size-16 items-center justify-center rounded-2xl border border-signal-400/30 bg-signal-400/[0.08] text-signal-300">
          {busy ? (
            <span className="absolute inset-0 rounded-2xl border border-signal-400/50 motion-safe:animate-pulse-ring" aria-hidden="true" />
          ) : null}
          <Icon name="activity" className="size-7" />
        </span>
        <h2 className="mt-6 text-balance text-2xl font-semibold tracking-tight">
          {busy ? "Running the pipeline…" : "Ready when you are"}
        </h2>
        <p className="mt-3 text-pretty text-fg-muted">
          {source === "dataset"
            ? `Pick one of the ${PED2_CATALOG.testClips} real UCSD Ped2 test videos and run the analysis. Alerts are compared with the official ground-truth labels.`
            : "Add an optional routine reference clip and the footage to monitor, then run the analysis. Videos are decoded locally in your browser."}
        </p>

        <ol className="mt-10 grid w-full gap-3 text-left sm:grid-cols-3">
          {STEPS.map((step, index) => (
            <li key={step.title} className="rounded-xl border border-white/[0.08] bg-ink-950/50 p-4">
              <Icon name={step.icon} className="size-5 text-signal-300" />
              <p className="mt-3 font-mono text-[0.68rem] uppercase tracking-[0.12em] text-fg-subtle">Step {index + 1}</p>
              <p className="mt-1 text-sm font-medium text-fg">{step.title}</p>
              <p className="mt-0.5 text-xs text-fg-muted">{step.text}</p>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
