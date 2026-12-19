"use client";

import { useId, useState } from "react";

import { formatPercent } from "@/lib/format";

import { CHART_COLORS, ChartLegend } from "./ChartCard";
import { linearScale } from "./scale";

const WIDTH = 560;
const HEIGHT = 260;
const MARGIN = { top: 14, right: 12, bottom: 34, left: 44 };

interface VarianceChartProps {
  explainedRatio: number[];
  cumulative: number[];
  components: number;
  threshold: number;
}

export function VarianceChart({ explainedRatio, cumulative, components, threshold }: VarianceChartProps) {
  const titleId = useId();
  const [hovered, setHovered] = useState<number | null>(null);
  const count = explainedRatio.length;
  const x = linearScale([0, count], [MARGIN.left, WIDTH - MARGIN.right]);
  const y = linearScale([0, 1], [HEIGHT - MARGIN.bottom, MARGIN.top]);
  const band = (WIDTH - MARGIN.left - MARGIN.right) / Math.max(count, 1);
  const barWidth = Math.max(2, band - 2);
  const labelEvery = count > 40 ? 10 : count > 20 ? 5 : 2;

  const line = cumulative.map((value, i) => `${i === 0 ? "M" : "L"}${x(i) + band / 2},${y(value)}`).join(" ");
  const tooltip =
    hovered === null
      ? null
      : { index: hovered, ratio: explainedRatio[hovered] ?? 0, cumulative: cumulative[hovered] ?? 0 };

  return (
    <div className="flex flex-col gap-4">
      <ChartLegend
        items={[
          { label: `Retained (PC1–PC${components})`, color: CHART_COLORS.pca, shape: "box" },
          { label: "Discarded", color: CHART_COLORS.pcaMuted, shape: "box" },
          { label: "Cumulative variance", color: "#e8eef8", shape: "line" },
          { label: `Target ${formatPercent(threshold, 0)}`, color: CHART_COLORS.truth, shape: "dash" },
        ]}
      />
      <div className="relative">
        <svg
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          className="block w-full"
          role="img"
          aria-labelledby={titleId}
          onPointerLeave={() => setHovered(null)}
        >
          <title id={titleId}>
            {`Explained variance per principal component. ${components} components retain ${formatPercent(
              cumulative[components - 1] ?? 0,
            )} of total variance.`}
          </title>

          {y.ticks(4).map((tick) => (
            <g key={tick}>
              <line x1={MARGIN.left} x2={WIDTH - MARGIN.right} y1={y(tick)} y2={y(tick)} stroke={CHART_COLORS.grid} />
              <text x={MARGIN.left - 8} y={y(tick) + 3} textAnchor="end" fontSize="10" fill={CHART_COLORS.label} className="font-mono">
                {`${Math.round(tick * 100)}%`}
              </text>
            </g>
          ))}

          {explainedRatio.map((value, i) => {
            const top = y(value);
            const height = Math.max(0, y(0) - top);
            const radius = Math.min(3, barWidth / 2, height);
            const left = x(i) + (band - barWidth) / 2;
            return (
              <g key={i}>
                <path
                  d={`M${left},${y(0)} V${top + radius} Q${left},${top} ${left + radius},${top} H${left + barWidth - radius} Q${
                    left + barWidth
                  },${top} ${left + barWidth},${top + radius} V${y(0)} Z`}
                  fill={i < components ? CHART_COLORS.pca : CHART_COLORS.pcaMuted}
                  opacity={hovered === null || hovered === i ? 1 : 0.55}
                />
                {(i + 1) % labelEvery === 0 || i === 0 ? (
                  <text x={x(i) + band / 2} y={HEIGHT - MARGIN.bottom + 15} textAnchor="middle" fontSize="10" fill={CHART_COLORS.label} className="font-mono">
                    {i + 1}
                  </text>
                ) : null}
                <rect
                  x={x(i)}
                  y={MARGIN.top}
                  width={band}
                  height={HEIGHT - MARGIN.top - MARGIN.bottom}
                  fill="transparent"
                  onPointerEnter={() => setHovered(i)}
                />
              </g>
            );
          })}

          <line x1={MARGIN.left} x2={WIDTH - MARGIN.right} y1={y(0) + 0.5} y2={y(0) + 0.5} stroke={CHART_COLORS.axis} />
          <line
            x1={MARGIN.left}
            x2={WIDTH - MARGIN.right}
            y1={y(threshold)}
            y2={y(threshold)}
            stroke={CHART_COLORS.truth}
            strokeDasharray="5 5"
            strokeWidth={1.5}
          />
          {components <= count ? (
            <line
              x1={x(components)}
              x2={x(components)}
              y1={MARGIN.top}
              y2={y(0)}
              stroke="#c4b8ff"
              strokeDasharray="2 4"
              strokeWidth={1.5}
            />
          ) : null}
          <path d={line} fill="none" stroke="#e8eef8" strokeWidth={2} strokeLinejoin="round" />
          <text x={(MARGIN.left + WIDTH - MARGIN.right) / 2} y={HEIGHT - 4} textAnchor="middle" fontSize="11" fill="#a3b0c5">
            Principal component
          </text>
        </svg>

        {tooltip ? (
          <div
            className="pointer-events-none absolute top-2 z-10 rounded-lg border border-white/10 bg-ink-950/95 px-3 py-2 font-mono text-xs shadow-xl"
            style={{
              left: `${((x(tooltip.index) + band / 2) / WIDTH) * 100}%`,
              transform: tooltip.index > count * 0.6 ? "translateX(calc(-100% - 10px))" : "translateX(10px)",
            }}
          >
            <p className="text-fg">PC{tooltip.index + 1}</p>
            <p className="text-fg-muted">
              {formatPercent(tooltip.ratio, 2)} · cum. {formatPercent(tooltip.cumulative)}
            </p>
          </div>
        ) : null}
      </div>
    </div>
  );
}
