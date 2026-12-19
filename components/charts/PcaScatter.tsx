"use client";

import { useId, useMemo, useState } from "react";

import { formatClock, formatPercent } from "@/lib/format";
import type { SegmentResult } from "@/lib/types";

import { CHART_COLORS, ChartLegend } from "./ChartCard";
import { linearScale, paddedExtent } from "./scale";

const WIDTH = 520;
const HEIGHT = 360;
const MARGIN = { top: 12, right: 14, bottom: 40, left: 46 };

const AXIS_PAIRS = [
  { label: "PC1 · PC2", x: 0, y: 1 },
  { label: "PC1 · PC3", x: 0, y: 2 },
  { label: "PC2 · PC3", x: 1, y: 2 },
] as const;

interface PcaScatterProps {
  segments: SegmentResult[];
  /** Routine (baseline) footage projected into the same space, drawn as context. */
  baselinePoints: number[][];
  explainedRatio: number[];
  activeIndex: number | null;
  onSelect: (segment: SegmentResult) => void;
}

export function PcaScatter({ segments, baselinePoints, explainedRatio, activeIndex, onSelect }: PcaScatterProps) {
  const titleId = useId();
  const [pairIndex, setPairIndex] = useState(0);
  const [hovered, setHovered] = useState<number | null>(null);
  const pair = AXIS_PAIRS[pairIndex] ?? AXIS_PAIRS[0];
  const availableDims = segments[0]?.pc.length ?? 2;

  const { xScale, yScale } = useMemo(() => {
    const xs = [...segments.map((s) => s.pc[pair.x] ?? 0), ...baselinePoints.map((p) => p[pair.x] ?? 0)];
    const ys = [...segments.map((s) => s.pc[pair.y] ?? 0), ...baselinePoints.map((p) => p[pair.y] ?? 0)];
    return {
      xScale: linearScale(paddedExtent(xs), [MARGIN.left, WIDTH - MARGIN.right]),
      yScale: linearScale(paddedExtent(ys), [HEIGHT - MARGIN.bottom, MARGIN.top]),
    };
  }, [segments, baselinePoints, pair.x, pair.y]);

  // Routine drawn first so anomalous marks sit on top.
  const ordered = useMemo(
    () => [...segments].sort((a, b) => Number(a.anomalous) - Number(b.anomalous)),
    [segments],
  );
  const anomalousCount = segments.filter((s) => s.anomalous).length;
  const hoveredSegment = hovered === null ? null : segments[hovered] ?? null;
  const active = activeIndex === null ? null : segments[activeIndex] ?? null;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ChartLegend
          items={[
            ...(baselinePoints.length ? [{ label: "Routine footage (learned)", color: "#5d6b88" }] : []),
            { label: `Monitored · routine (${segments.length - anomalousCount})`, color: CHART_COLORS.routine },
            { label: `Monitored · alert (${anomalousCount})`, color: CHART_COLORS.anomaly },
          ]}
        />
        <div role="radiogroup" aria-label="Principal component axes" className="flex rounded-lg border border-white/10 bg-ink-950/60 p-0.5">
          {AXIS_PAIRS.map((option, index) => {
            const disabled = Math.max(option.x, option.y) >= availableDims;
            return (
              <button
                key={option.label}
                type="button"
                role="radio"
                aria-checked={index === pairIndex}
                disabled={disabled}
                onClick={() => setPairIndex(index)}
                className={`rounded-md px-2.5 py-1 font-mono text-[0.7rem] transition-colors disabled:opacity-40 ${
                  index === pairIndex ? "bg-white/10 text-fg" : "text-fg-subtle hover:text-fg"
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="relative">
        <svg
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          className="block w-full"
          role="img"
          aria-labelledby={titleId}
          onPointerLeave={() => setHovered(null)}
        >
          <title id={titleId}>
            {`Segments projected on ${pair.label}. ${anomalousCount} of ${segments.length} segments flagged anomalous.`}
          </title>

          {xScale.ticks(6).map((tick) => (
            <g key={`x${tick}`}>
              <line x1={xScale(tick)} x2={xScale(tick)} y1={MARGIN.top} y2={HEIGHT - MARGIN.bottom} stroke={CHART_COLORS.grid} />
              <text x={xScale(tick)} y={HEIGHT - MARGIN.bottom + 16} textAnchor="middle" fontSize="10" fill={CHART_COLORS.label} className="font-mono">
                {tick}
              </text>
            </g>
          ))}
          {yScale.ticks(5).map((tick) => (
            <g key={`y${tick}`}>
              <line x1={MARGIN.left} x2={WIDTH - MARGIN.right} y1={yScale(tick)} y2={yScale(tick)} stroke={CHART_COLORS.grid} />
              <text x={MARGIN.left - 8} y={yScale(tick) + 3} textAnchor="end" fontSize="10" fill={CHART_COLORS.label} className="font-mono">
                {tick}
              </text>
            </g>
          ))}

          <text x={(MARGIN.left + WIDTH - MARGIN.right) / 2} y={HEIGHT - 6} textAnchor="middle" fontSize="11" fill="#a3b0c5">
            {`PC${pair.x + 1} (${formatPercent(explainedRatio[pair.x] ?? 0)})`}
          </text>
          <text
            transform={`translate(13 ${(MARGIN.top + HEIGHT - MARGIN.bottom) / 2}) rotate(-90)`}
            textAnchor="middle"
            fontSize="11"
            fill="#a3b0c5"
          >
            {`PC${pair.y + 1} (${formatPercent(explainedRatio[pair.y] ?? 0)})`}
          </text>

          {baselinePoints.map((point, i) => (
            <circle key={`b${i}`} cx={xScale(point[pair.x] ?? 0)} cy={yScale(point[pair.y] ?? 0)} r={2.2} fill="#5d6b88" fillOpacity={0.45} />
          ))}

          {ordered.map((segment) => {
            const cx = xScale(segment.pc[pair.x] ?? 0);
            const cy = yScale(segment.pc[pair.y] ?? 0);
            const emphasised = segment.index === hovered || segment.index === activeIndex;
            return (
              <g key={segment.index}>
                <circle
                  cx={cx}
                  cy={cy}
                  r={segment.anomalous ? 5.5 : 4.5}
                  fill={segment.anomalous ? CHART_COLORS.anomaly : CHART_COLORS.routine}
                  fillOpacity={segment.anomalous ? 1 : 0.8}
                  stroke={CHART_COLORS.surface}
                  strokeWidth={2}
                />
                {emphasised ? <circle cx={cx} cy={cy} r={10} fill="none" stroke="#e8eef8" strokeWidth={1.5} /> : null}
                <circle
                  cx={cx}
                  cy={cy}
                  r={11}
                  fill="transparent"
                  className="cursor-pointer"
                  onPointerEnter={() => setHovered(segment.index)}
                  onClick={() => onSelect(segment)}
                />
              </g>
            );
          })}
        </svg>

        {hoveredSegment ? (
          <ScatterTooltip
            segment={hoveredSegment}
            left={(xScale(hoveredSegment.pc[pair.x] ?? 0) / WIDTH) * 100}
            top={(yScale(hoveredSegment.pc[pair.y] ?? 0) / HEIGHT) * 100}
          />
        ) : null}
      </div>

      <p className="text-xs text-fg-subtle" aria-live="polite">
        {active
          ? `Playhead segment #${active.index + 1} · ${formatClock(active.startSec)} · cluster C${active.cluster + 1}`
          : "Click a point to jump the feed to that segment."}
      </p>
    </div>
  );
}

function ScatterTooltip({ segment, left, top }: { segment: SegmentResult; left: number; top: number }) {
  const flip = left > 62;
  return (
    <div
      className="pointer-events-none absolute z-10 w-52 rounded-xl border border-white/10 bg-ink-950/95 p-3 text-xs shadow-2xl backdrop-blur"
      style={{
        left: `${left}%`,
        top: `${top}%`,
        transform: `translate(${flip ? "calc(-100% - 14px)" : "14px"}, -50%)`,
      }}
    >
      <p className="flex items-center justify-between font-medium text-fg">
        Segment #{segment.index + 1}
        <span className={segment.anomalous ? "text-anomaly-soft" : "text-[#9ccbf7]"}>
          {segment.anomalous ? "Alert" : "Routine"}
        </span>
      </p>
      <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 font-mono text-fg-muted">
        <dt>Time</dt>
        <dd className="text-right text-fg">{formatClock(segment.startSec)}</dd>
        <dt>Label</dt>
        <dd className="text-right text-fg">{segment.cluster === -1 ? "−1" : `C${segment.cluster + 1}`}</dd>
        <dt>z-score</dt>
        <dd className="text-right text-fg">{segment.zscore.toFixed(2)}</dd>
        <dt>Recon. err</dt>
        <dd className="text-right text-fg">{segment.reconstructionError.toFixed(3)}</dd>
      </dl>
    </div>
  );
}
