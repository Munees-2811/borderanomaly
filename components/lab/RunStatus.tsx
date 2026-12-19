import { Icon } from "@/components/ui/Icon";
import type { AnalysisStatus, ExtractionStatus } from "@/hooks/useAnalysis";

interface RunStatusProps {
  status: AnalysisStatus;
  progress: ExtractionStatus | null;
  error: string | null;
}

const MESSAGES: Partial<Record<AnalysisStatus, string>> = {
  extracting: "Sampling grayscale frames in your browser…",
  analyzing: "Projecting into PCA space and scoring against routine clusters…",
};

export function RunStatus({ status, progress, error }: RunStatusProps) {
  const message = MESSAGES[status];
  const percent = progress ? Math.round((progress.done / progress.total) * 100) : null;

  return (
    <div aria-live="polite" className="min-h-0">
      {message ? (
        <div className="flex flex-col gap-2.5 rounded-xl border border-signal-400/20 bg-signal-400/[0.05] p-3.5">
          <p className="flex items-center gap-2.5 text-sm text-fg">
            <span className="relative flex size-2.5 shrink-0">
              <span className="absolute inline-flex size-full rounded-full bg-signal-400 motion-safe:animate-pulse-ring" />
              <span className="relative inline-flex size-2.5 rounded-full bg-signal-400" />
            </span>
            {message}
          </p>
          {status === "extracting" && progress ? (
            <>
              <div
                className="h-1.5 overflow-hidden rounded-full bg-ink-700"
                role="progressbar"
                aria-label="Frame sampling progress"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={percent ?? 0}
              >
                <div className="h-full rounded-full bg-signal-400 transition-[width] duration-150" style={{ width: `${percent}%` }} />
              </div>
              <p className="font-mono text-xs text-fg-subtle">
                {progress.role === "reference" ? "Reference" : "Monitored"} clip · {progress.done} / {progress.total} frames
              </p>
            </>
          ) : null}
        </div>
      ) : null}
      {status === "error" && error ? (
        <div role="alert" className="flex gap-2.5 rounded-xl border border-anomaly/30 bg-anomaly/[0.08] p-3.5 text-sm text-fg">
          <Icon name="alert" className="mt-0.5 size-4 shrink-0 text-anomaly-soft" />
          <p>{error}</p>
        </div>
      ) : null}
    </div>
  );
}
