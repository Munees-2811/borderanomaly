"use client";

import { ChartCard } from "@/components/charts/ChartCard";
import { RocChart } from "@/components/charts/RocChart";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { clipLabel } from "@/lib/dataset";
import { formatPercent } from "@/lib/format";
import type { BenchmarkResult } from "@/lib/types";

import { MetricTiles } from "./results/MetricTiles";

interface BenchmarkPanelProps {
  result: BenchmarkResult;
  live: boolean;
  running: boolean;
  error: string | null;
  onRun: () => void;
  onOpenClip: (clipId: string) => void;
}

function pct(value: number | null): string {
  return value === null ? "n/a" : formatPercent(value, 0);
}

export function BenchmarkPanel({ result, live, running, error, onRun, onOpenClip }: BenchmarkPanelProps) {
  const operating =
    result.falsePositiveRate !== null && result.recall !== null ? { fpr: result.falsePositiveRate, tpr: result.recall } : null;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl">
          <p className="eyebrow">Real-world evaluation</p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight">UCSD Ped2 benchmark — all {result.testClips} test videos</h2>
          <p className="mt-2 text-sm leading-relaxed text-fg-muted">
            Routine model learned from {result.trainClips} normal-only videos ({result.trainFrames.toLocaleString()} frames,{" "}
            {result.trainSegments.toLocaleString()} segments). Scored on {result.testFrames.toLocaleString()} test frames against
            the official frame-level labels — {result.anomalousFrames.toLocaleString()} of them anomalous. Labels are never used for
            learning.
          </p>
        </div>
        <div className="flex flex-col items-end gap-2">
          <Button onClick={onRun} disabled={running} variant={live ? "secondary" : "primary"}>
            <Icon name="activity" className="size-4" />
            {running ? "Evaluating…" : "Re-evaluate with current parameters"}
          </Button>
          <p className="font-mono text-xs text-fg-subtle" aria-live="polite">
            {live ? `Live result${result.processingMs ? ` · ${Math.round(result.processingMs)} ms` : ""}` : "Default parameters · precomputed"}
          </p>
        </div>
      </div>

      {error ? (
        <div role="alert" className="flex gap-2.5 rounded-xl border border-anomaly/30 bg-anomaly/[0.08] p-3.5 text-sm text-fg">
          <Icon name="alert" className="mt-0.5 size-4 shrink-0 text-anomaly-soft" />
          <p>{error}</p>
        </div>
      ) : null}

      <div className={running ? "opacity-60 transition-opacity" : "transition-opacity"} aria-busy={running}>
        <div className="flex flex-col gap-6">
          <ChartCard
            id="benchmark-metrics-title"
            title="Frame-level detection performance"
            description={`${result.method}: ${result.components} principal components (${formatPercent(result.retainedVariance)} variance) · ${result.clusters} HDBSCAN routine clusters · label −1 when z > ${result.params.zThreshold}.`}
          >
            <MetricTiles metrics={result} />
          </ChartCard>

          <div className="grid gap-6 2xl:grid-cols-[1fr_1.3fr]">
            <ChartCard
              id="roc-title"
              title="ROC curve"
              description="Detection rate against false-alarm rate as the alert threshold sweeps. Red marks the current threshold."
            >
              <RocChart points={result.roc} auc={result.frameAuc} operating={operating} />
            </ChartCard>

            <ChartCard
              id="per-clip-title"
              title="Per-video results"
              description="Strengths and weaknesses are reported clip by clip. Select a video to analyse it."
            >
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-sm">
                  <caption className="sr-only">Benchmark results per UCSD Ped2 test video</caption>
                  <thead>
                    <tr className="border-b border-white/[0.08] text-left text-xs text-fg-subtle">
                      <th scope="col" className="pb-2.5 font-medium">Video</th>
                      <th scope="col" className="pb-2.5 text-right font-medium">Labelled anomalous</th>
                      <th scope="col" className="pb-2.5 text-right font-medium">AUC</th>
                      <th scope="col" className="pb-2.5 text-right font-medium">Precision</th>
                      <th scope="col" className="pb-2.5 text-right font-medium">Recall</th>
                      <th scope="col" className="pb-2.5"><span className="sr-only">Open</span></th>
                    </tr>
                  </thead>
                  <tbody className="font-mono text-xs">
                    {result.clips.map((clip) => (
                      <tr key={clip.clipId} className="border-b border-white/[0.05] last:border-0">
                        <th scope="row" className="py-2.5 text-left font-sans text-sm font-medium text-fg">
                          {clipLabel(clip.clipId)}
                        </th>
                        <td className="py-2.5 text-right text-fg-muted">
                          {clip.anomalousFrames}/{clip.frames}
                        </td>
                        <td className="py-2.5 text-right text-fg" title={clip.frameAuc === null ? "AUC undefined: every frame is labelled anomalous" : undefined}>
                          {clip.frameAuc === null ? "—" : clip.frameAuc.toFixed(2)}
                        </td>
                        <td className="py-2.5 text-right text-fg-muted">{pct(clip.precision)}</td>
                        <td className="py-2.5 text-right">
                          <span className="inline-flex items-center gap-2">
                            <span className="h-1.5 w-14 overflow-hidden rounded-full bg-ink-700" aria-hidden="true">
                              <span className="block h-full rounded-full bg-signal-400" style={{ width: `${(clip.recall ?? 0) * 100}%` }} />
                            </span>
                            <span className="w-9 text-fg-muted">{pct(clip.recall)}</span>
                          </span>
                        </td>
                        <td className="py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => onOpenClip(clip.clipId)}
                            className="rounded-md px-2 py-1 font-sans text-xs text-signal-300 hover:bg-signal-400/10"
                            aria-label={`Analyse ${clipLabel(clip.clipId)}`}
                          >
                            Analyse
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-4 text-xs leading-relaxed text-fg-subtle">
                “—” AUC: every frame in that video is labelled anomalous, so a ranking score is undefined; recall still applies.
              </p>
            </ChartCard>
          </div>
        </div>
      </div>
    </div>
  );
}
