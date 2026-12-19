import { formatPercent } from "@/lib/format";
import type { AnalysisResult } from "@/lib/types";

interface Kpi {
  label: string;
  value: string;
  detail: string;
  tone?: "signal" | "pca" | "anomaly";
}

const TONES: Record<NonNullable<Kpi["tone"]>, string> = {
  signal: "text-signal-300",
  pca: "text-pca-300",
  anomaly: "text-anomaly-soft",
};

const BASELINE_LABEL: Record<AnalysisResult["baselineSource"], string> = {
  "ped2-train": "normal-only training footage",
  reference: "your routine reference clip",
  self: "the monitored clip itself",
};

export function KpiStrip({ result }: { result: AnalysisResult }) {
  const { pca, clustering, meta, events, params } = result;

  const kpis: Kpi[] = [
    {
      label: "Dimensionality",
      value: `${pca.inputDim} → ${pca.components}`,
      detail: `${pca.compressionRatio.toFixed(1)}× compression per segment`,
      tone: "pca",
    },
    {
      label: "Variance retained",
      value: formatPercent(pca.retainedVariance),
      detail: `target ${formatPercent(params.varianceThreshold, 0)}`,
      tone: "pca",
    },
    {
      label: "Anomaly-relevant variance",
      value: pca.anomalyRelevantRetention === null ? "—" : formatPercent(pca.anomalyRelevantRetention),
      detail: pca.anomalyRelevantRetention === null ? "no alerts to measure" : "of alerted deviation kept by PCA",
      tone: "signal",
    },
    {
      label: "HDBSCAN clusters",
      value: String(clustering.clusterCount),
      detail: `${clustering.baselineSegments.toLocaleString()} segments from ${BASELINE_LABEL[result.baselineSource]} · min size ${clustering.minClusterSize}`,
      tone: "signal",
    },
    {
      label: "Outliers (−1)",
      value: `${clustering.outlierSegments} / ${meta.segmentCount}`,
      detail: `${events.length} alert event${events.length === 1 ? "" : "s"} after merging`,
      tone: "anomaly",
    },
    {
      label: "Processing",
      value: `${Math.round(meta.processingMs)} ms`,
      detail: `${meta.frameCount} frames · ${meta.fps} fps`,
    },
  ];

  return (
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.06] md:grid-cols-3 2xl:grid-cols-6">
      {kpis.map((kpi) => (
        <div key={kpi.label} className="flex flex-col gap-1.5 bg-ink-850 p-4 sm:p-5">
          <dt className="text-xs text-fg-subtle">{kpi.label}</dt>
          <dd className={`font-mono text-xl font-semibold tabular-nums sm:text-2xl ${kpi.tone ? TONES[kpi.tone] : "text-fg"}`}>
            {kpi.value}
          </dd>
          <dd className="text-xs leading-snug text-fg-muted">{kpi.detail}</dd>
        </div>
      ))}
    </dl>
  );
}
