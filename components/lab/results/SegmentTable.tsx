import { formatClock } from "@/lib/format";
import type { SegmentResult } from "@/lib/types";

import { RoleBadge } from "./ClusterTable";

interface SegmentTableProps {
  segments: SegmentResult[];
  activeIndex: number | null;
  onSeek: (seconds: number) => void;
}

/** Accessible tabular view of every segment — the text alternative to the scatter and timeline. */
export function SegmentTable({ segments, activeIndex, onSeek }: SegmentTableProps) {
  return (
    <details className="surface group p-5 sm:p-6">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 marker:hidden">
        <span className="flex flex-col gap-1">
          <span className="text-base font-semibold tracking-tight text-fg">All segments</span>
          <span className="text-sm text-fg-muted">Table view of every analysed window with PCA coordinates and scores.</span>
        </span>
        <span className="rounded-lg border border-white/10 px-3 py-1.5 text-xs text-fg-muted group-open:text-fg">
          <span className="group-open:hidden">Show table</span>
          <span className="hidden group-open:inline">Hide table</span>
        </span>
      </summary>
      <div className="mt-5 max-h-[28rem] overflow-auto rounded-xl border border-white/[0.06]">
        <table className="w-full min-w-[720px] text-sm">
          <caption className="sr-only">Per-segment analysis results</caption>
          <thead className="sticky top-0 bg-ink-800 text-left text-xs text-fg-subtle">
            <tr>
              <th scope="col" className="px-3 py-2.5 font-medium">#</th>
              <th scope="col" className="px-3 py-2.5 font-medium">Time</th>
              <th scope="col" className="px-3 py-2.5 font-medium">Role</th>
              <th scope="col" className="px-3 py-2.5 font-medium">Label</th>
              <th scope="col" className="px-3 py-2.5 text-right font-medium">PC1</th>
              <th scope="col" className="px-3 py-2.5 text-right font-medium">PC2</th>
              <th scope="col" className="px-3 py-2.5 text-right font-medium">z-score</th>
              <th scope="col" className="px-3 py-2.5 text-right font-medium">Recon. err</th>
              <th scope="col" className="px-3 py-2.5"><span className="sr-only">Jump</span></th>
            </tr>
          </thead>
          <tbody className="font-mono text-xs">
            {segments.map((segment) => (
              <tr
                key={segment.index}
                className={`border-t border-white/[0.04] ${segment.index === activeIndex ? "bg-white/[0.05]" : ""}`}
              >
                <td className="px-3 py-2 text-fg-subtle">{segment.index + 1}</td>
                <td className="px-3 py-2 text-fg">{formatClock(segment.startSec)}</td>
                <td className="px-3 py-2 font-sans">
                  <RoleBadge role={segment.anomalous ? "anomalous" : "routine"} />
                </td>
                <td className={`px-3 py-2 ${segment.cluster === -1 ? "text-anomaly-soft" : "text-fg-muted"}`}>
                  {segment.cluster === -1 ? `−1 (near C${segment.nearestCluster + 1})` : `C${segment.cluster + 1}`}
                </td>
                <td className="px-3 py-2 text-right text-fg-muted">{(segment.pc[0] ?? 0).toFixed(2)}</td>
                <td className="px-3 py-2 text-right text-fg-muted">{(segment.pc[1] ?? 0).toFixed(2)}</td>
                <td className={`px-3 py-2 text-right ${segment.anomalous ? "text-anomaly-soft" : "text-fg"}`}>
                  {segment.zscore.toFixed(2)}
                </td>
                <td className="px-3 py-2 text-right text-fg-muted">{segment.reconstructionError.toFixed(3)}</td>
                <td className="px-3 py-2 text-right">
                  <button
                    type="button"
                    onClick={() => onSeek(segment.startSec)}
                    className="rounded-md px-2 py-1 font-sans text-xs text-signal-300 hover:bg-signal-400/10"
                    aria-label={`Jump to segment ${segment.index + 1} at ${formatClock(segment.startSec)}`}
                  >
                    Jump
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
