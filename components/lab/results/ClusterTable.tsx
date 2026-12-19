import { Icon } from "@/components/ui/Icon";
import { formatPercent } from "@/lib/format";
import type { BaselineSource, ClusterResult, SegmentRole } from "@/lib/types";

export function RoleBadge({ role }: { role: SegmentRole }) {
  const anomalous = role === "anomalous";
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[0.7rem] font-medium ${
        anomalous ? "border-anomaly/40 bg-anomaly/10 text-anomaly-soft" : "border-routine/40 bg-routine/10 text-[#a9d2fa]"
      }`}
    >
      <Icon name={anomalous ? "alert" : "shield"} className="size-3" />
      {anomalous ? "Anomalous (−1)" : "Routine"}
    </span>
  );
}

interface ClusterTableProps {
  clusters: ClusterResult[];
  outlierSegments: number;
  baselineNoise: number;
  baselineSource: BaselineSource;
}

export function ClusterTable({ clusters, outlierSegments, baselineNoise, baselineSource }: ClusterTableProps) {
  const sorted = [...clusters].sort((a, b) => b.size - a.size);
  const learnedFrom = baselineSource === "self" ? "Share of clip" : "Share of routine footage";

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[560px] text-sm">
        <caption className="sr-only">HDBSCAN clusters of routine activity and anomalous outliers</caption>
        <thead>
          <tr className="border-b border-white/[0.08] text-left text-xs text-fg-subtle">
            <th scope="col" className="pb-2.5 font-medium">Label</th>
            <th scope="col" className="pb-2.5 font-medium">Role</th>
            <th scope="col" className="pb-2.5 font-medium">{learnedFrom}</th>
            <th scope="col" className="pb-2.5 text-right font-medium">Monitored segments</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((cluster) => (
            <tr key={cluster.id} className="border-b border-white/[0.05]">
              <th scope="row" className="py-3 text-left font-mono font-medium text-fg">
                C{cluster.id + 1}
              </th>
              <td className="py-3">
                <RoleBadge role="routine" />
              </td>
              <td className="py-3">
                <div className="flex items-center gap-3">
                  <span className="h-1.5 w-24 overflow-hidden rounded-full bg-ink-700">
                    <span className="block h-full rounded-full bg-routine" style={{ width: `${cluster.share * 100}%` }} />
                  </span>
                  <span className="font-mono text-xs text-fg-muted">
                    {cluster.size} · {formatPercent(cluster.share, 0)}
                  </span>
                </div>
              </td>
              <td className="py-3 text-right font-mono text-fg-muted">{cluster.monitoredSize}</td>
            </tr>
          ))}
          <tr>
            <th scope="row" className="py-3 text-left font-mono font-medium text-anomaly-soft">
              −1
            </th>
            <td className="py-3">
              <RoleBadge role="anomalous" />
            </td>
            <td className="py-3 font-mono text-xs text-fg-muted">
              {baselineNoise} sparse routine point{baselineNoise === 1 ? "" : "s"} (HDBSCAN noise)
            </td>
            <td className={`py-3 text-right font-mono ${outlierSegments ? "text-anomaly-soft" : "text-fg-muted"}`}>{outlierSegments}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}
