"use client";

import { useId, useState } from "react";

import { formatPercent } from "@/lib/format";
import type { RocPoint } from "@/lib/types";

import { CHART_COLORS, ChartLegend } from "./ChartCard";
import { linearScale } from "./scale";

const SIZE = 320;
const MARGIN = { top: 12, right: 14, bottom: 40, left: 46 };

interface RocChartProps {
  points: RocPoint[];
  auc: number | null;
  /** Operating point at the current z-threshold. */
  operating?: { fpr: number; tpr: number } | null;
}

export function RocChart({ points, auc, operating }: RocChartProps) {
  const titleId = useId();
  const [hovered, setHovered] = useState<number | null>(null);
  const x = linearScale([0, 1], [MARGIN.left, SIZE - MARGIN.right]);
  const y = linearScale([0, 1], [SIZE - MARGIN.bottom, MARGIN.top]);
  const path = points.map((p, i) => `${i === 0 ? "M" : "L"}${x(p.fpr)},${y(p.tpr)}`).join(" ");
  const area = `${path} L${x(1)},${y(0)} L${x(0)},${y(0)} Z`;
  const point = hovered === null ? null : points[hovered] ?? null;

  return (
    <div className="flex flex-col gap-3">
      <ChartLegend
        items={[
          { label: `ROC curve · AUC ${auc === null ? "n/a" : auc.toFixed(3)}`, color: CHART_COLORS.pca, shape: "line" },
          { label: "Chance (AUC 0.5)", color: "#74829a", shape: "dash" },
          ...(operating ? [{ label: "Current threshold", color: CHART_COLORS.anomaly }] : []),
        ]}
      />
      <div className="relative mx-auto w-full max-w-md">
        <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="block w-full" role="img" aria-labelledby={titleId} onPointerLeave={() => setHovered(null)}>
          <title id={titleId}>
            {`Frame-level ROC curve against official labels, area under curve ${auc === null ? "not available" : auc.toFixed(3)}.`}
          </title>
          {[0, 0.25, 0.5, 0.75, 1].map((tick) => (
            <g key={tick}>
              <line x1={x(tick)} x2={x(tick)} y1={MARGIN.top} y2={SIZE - MARGIN.bottom} stroke={CHART_COLORS.grid} />
              <line x1={MARGIN.left} x2={SIZE - MARGIN.right} y1={y(tick)} y2={y(tick)} stroke={CHART_COLORS.grid} />
              <text x={x(tick)} y={SIZE - MARGIN.bottom + 15} textAnchor="middle" fontSize="10" fill={CHART_COLORS.label} className="font-mono">
                {tick}
              </text>
              <text x={MARGIN.left - 8} y={y(tick) + 3} textAnchor="end" fontSize="10" fill={CHART_COLORS.label} className="font-mono">
                {tick}
              </text>
            </g>
          ))}
          <line x1={x(0)} y1={y(0)} x2={x(1)} y2={y(1)} stroke="#74829a" strokeDasharray="4 5" />
          <path d={area} fill={CHART_COLORS.pca} fillOpacity={0.1} />
          <path d={path} fill="none" stroke={CHART_COLORS.pca} strokeWidth={2} strokeLinejoin="round" />
          {operating ? (
            <circle cx={x(operating.fpr)} cy={y(operating.tpr)} r={6} fill={CHART_COLORS.anomaly} stroke={CHART_COLORS.surface} strokeWidth={2} />
          ) : null}
          {point ? <circle cx={x(point.fpr)} cy={y(point.tpr)} r={5} fill="#e8eef8" stroke={CHART_COLORS.surface} strokeWidth={2} /> : null}
          {points.map((p, i) => (
            <circle key={i} cx={x(p.fpr)} cy={y(p.tpr)} r={8} fill="transparent" onPointerEnter={() => setHovered(i)} />
          ))}
          <text x={(MARGIN.left + SIZE - MARGIN.right) / 2} y={SIZE - 6} textAnchor="middle" fontSize="11" fill="#a3b0c5">
            False-alarm rate (FPR)
          </text>
          <text transform={`translate(13 ${(MARGIN.top + SIZE - MARGIN.bottom) / 2}) rotate(-90)`} textAnchor="middle" fontSize="11" fill="#a3b0c5">
            Detection rate (TPR)
          </text>
        </svg>
        {point ? (
          <div
            className="pointer-events-none absolute z-10 rounded-lg border border-white/10 bg-ink-950/95 px-3 py-2 font-mono text-xs shadow-xl"
            style={{ left: `${(x(point.fpr) / SIZE) * 100}%`, top: `${(y(point.tpr) / SIZE) * 100}%`, transform: "translate(12px, -110%)" }}
          >
            <p className="text-fg">z &gt; {point.threshold === null ? "∞" : point.threshold.toFixed(2)}</p>
            <p className="text-fg-muted">
              TPR {formatPercent(point.tpr)} · FPR {formatPercent(point.fpr)}
            </p>
          </div>
        ) : null}
      </div>
    </div>
  );
}
