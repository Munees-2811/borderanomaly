import { formatPercent } from "@/lib/format";
import type { BinaryMetrics } from "@/lib/types";

interface MetricTilesProps {
  metrics: BinaryMetrics & { frameAuc: number | null };
  compact?: boolean;
}

function show(value: number | null, asPercent = true): string {
  if (value === null) return "n/a";
  return asPercent ? formatPercent(value) : value.toFixed(3);
}

/** Frame-level evaluation against official labels: AUC, precision, recall, F1, false-alarm rate and confusion matrix. */
export function MetricTiles({ metrics, compact = false }: MetricTilesProps) {
  const tiles = [
    { label: "Frame AUC", value: show(metrics.frameAuc, false), hint: "threshold-free ranking quality (0.5 = chance)" },
    { label: "Precision", value: show(metrics.precision), hint: "alerts that were real anomalies" },
    { label: "Recall", value: show(metrics.recall), hint: "anomalous frames that raised an alert" },
    { label: "F1 score", value: show(metrics.f1), hint: "balance of precision and recall" },
    { label: "False-alarm rate", value: show(metrics.falsePositiveRate), hint: "normal frames wrongly alerted" },
  ];

  return (
    <div className="flex flex-col gap-4">
      <dl className={`grid gap-px overflow-hidden rounded-xl border border-white/[0.08] bg-white/[0.06] ${compact ? "grid-cols-2 sm:grid-cols-5" : "grid-cols-2 lg:grid-cols-5"}`}>
        {tiles.map((tile) => (
          <div key={tile.label} className="flex flex-col gap-1 bg-ink-850 p-3.5">
            <dt className="text-[0.7rem] text-fg-subtle">{tile.label}</dt>
            <dd className="font-mono text-lg font-semibold tabular-nums text-fg">{tile.value}</dd>
            <dd className="text-[0.68rem] leading-snug text-fg-muted">{tile.hint}</dd>
          </div>
        ))}
      </dl>

      <table className="w-full max-w-sm text-xs">
        <caption className="mb-2 text-left text-xs font-medium text-fg-subtle">Confusion matrix (frames)</caption>
        <thead>
          <tr className="text-fg-subtle">
            <th scope="col" className="p-1.5 text-left font-normal" />
            <th scope="col" className="p-1.5 font-normal">Alert</th>
            <th scope="col" className="p-1.5 font-normal">No alert</th>
          </tr>
        </thead>
        <tbody className="font-mono">
          <tr>
            <th scope="row" className="p-1.5 text-left font-sans font-normal text-fg-muted">Labelled anomaly</th>
            <td className="rounded-md bg-good/15 p-1.5 text-center text-fg">TP {metrics.tp}</td>
            <td className="rounded-md bg-anomaly/10 p-1.5 text-center text-fg">FN {metrics.fn}</td>
          </tr>
          <tr>
            <th scope="row" className="p-1.5 text-left font-sans font-normal text-fg-muted">Labelled normal</th>
            <td className="rounded-md bg-anomaly/10 p-1.5 text-center text-fg">FP {metrics.fp}</td>
            <td className="rounded-md bg-good/15 p-1.5 text-center text-fg">TN {metrics.tn}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}
