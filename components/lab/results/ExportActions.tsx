"use client";

import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import type { AnalysisResult } from "@/lib/types";

function download(filename: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function toCsv(result: AnalysisResult): string {
  const pcCount = result.segments[0]?.pc.length ?? 0;
  const header = [
    "segment",
    "start_sec",
    "end_sec",
    "nearest_cluster",
    "alert",
    "zscore",
    "distance",
    "reconstruction_error",
    ...Array.from({ length: pcCount }, (_, i) => `pc${i + 1}`),
  ];
  const rows = result.segments.map((s) =>
    [
      s.index + 1,
      s.startSec.toFixed(3),
      s.endSec.toFixed(3),
      s.cluster + 1,
      s.anomalous,
      s.zscore.toFixed(5),
      s.distance.toFixed(5),
      s.reconstructionError.toFixed(6),
      ...s.pc.map((v) => v.toFixed(5)),
    ].join(","),
  );
  return [header.join(","), ...rows].join("\n");
}

export function ExportActions({ result }: { result: AnalysisResult }) {
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
  const base = `pca-anomaly-${result.meta.clipId?.toLowerCase() ?? result.meta.source}-${stamp}`;
  return (
    <div className="flex flex-wrap gap-2">
      <Button size="sm" variant="secondary" onClick={() => download(`${base}.csv`, toCsv(result), "text/csv")}>
        <Icon name="download" className="size-4" />
        Segments CSV
      </Button>
      <Button
        size="sm"
        variant="secondary"
        onClick={() => download(`${base}.json`, JSON.stringify(result, null, 2), "application/json")}
      >
        <Icon name="download" className="size-4" />
        Full JSON
      </Button>
    </div>
  );
}
