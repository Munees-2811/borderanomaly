"use client";

import { useId, useMemo } from "react";

import { formatClock } from "@/lib/format";
import type { AnomalyEvent, FrameRange, SegmentResult } from "@/lib/types";

import { CHART_COLORS, ChartLegend } from "../charts/ChartCard";

interface ActivityTimelineProps {
  segments: SegmentResult[];
  events: AnomalyEvent[];
  /** Official frame-level labels (inclusive frame ranges), when the footage has ground truth. */
  truthRanges?: FrameRange[];
  fps: number;
  duration: number;
  time: number;
  zThreshold: number;
  onSeek: (seconds: number) => void;
}

const BAR_AREA_HEIGHT = 96;

/** Per-segment anomaly score over time, detected events, optional ground-truth labels and a seekable playhead. */
export function ActivityTimeline({ segments, events, truthRanges, fps, duration, time, zThreshold, onSeek }: ActivityTimelineProps) {
  const sliderId = useId();
  const pct = (seconds: number) => `${Math.min(100, Math.max(0, (seconds / duration) * 100))}%`;

  const { maxZ, step } = useMemo(() => {
    const top = Math.max(zThreshold * 1.6, ...segments.map((s) => s.zscore));
    const first = segments[0];
    const second = segments[1];
    const stride = first && second ? second.startSec - first.startSec : duration / Math.max(segments.length, 1);
    return { maxZ: top, step: stride };
  }, [segments, zThreshold, duration]);

  const ticks = useMemo(() => {
    const interval = duration > 90 ? 20 : duration > 40 ? 10 : duration > 12 ? 2 : 1;
    return Array.from({ length: Math.floor(duration / interval) + 1 }, (_, i) => i * interval);
  }, [duration]);

  const thresholdBottom = `${(zThreshold / maxZ) * 100}%`;

  return (
    <div className="flex flex-col gap-3">
      <ChartLegend
        items={[
          { label: "Routine segment", color: CHART_COLORS.routine, shape: "box" },
          { label: "Anomalous segment", color: CHART_COLORS.anomaly, shape: "box" },
          { label: `z-threshold ${zThreshold}`, color: "#a3b0c5", shape: "dash" },
          ...(truthRanges ? [{ label: "Labelled anomaly (official ground truth)", color: CHART_COLORS.truth, shape: "box" as const }] : []),
        ]}
      />

      <div className="relative rounded-xl border border-white/[0.08] bg-ink-950/60 px-3 pb-2 pt-3 focus-within:ring-2 focus-within:ring-signal-400/60">
        {/* Score bars */}
        <div className="relative" style={{ height: BAR_AREA_HEIGHT }} aria-hidden="true">
          {events.map((event) => (
            <div
              key={event.id}
              className="absolute inset-y-0 rounded-md bg-anomaly/[0.12] ring-1 ring-inset ring-anomaly/30"
              style={{ left: pct(event.startSec), width: `calc(${pct(event.endSec - event.startSec)})` }}
            />
          ))}
          <div className="absolute inset-x-0 border-t border-dashed border-fg-muted/50" style={{ bottom: thresholdBottom }} />
          {segments.map((segment) => {
            const center = (segment.startSec + segment.endSec) / 2;
            const height = Math.max(4, (Math.max(segment.zscore, 0) / maxZ) * 100);
            return (
              <div
                key={segment.index}
                className="absolute bottom-0 rounded-t-[3px]"
                style={{
                  left: `calc(${pct(center - step / 2)} + 1px)`,
                  width: `calc(${pct(step)} - 2px)`,
                  minWidth: 2,
                  height: `${Math.min(height, 100)}%`,
                  backgroundColor: segment.anomalous ? CHART_COLORS.anomaly : CHART_COLORS.routine,
                  opacity: segment.anomalous ? 1 : 0.55,
                }}
              />
            );
          })}
        </div>

        {/* Ground truth lane */}
        {truthRanges ? (
          <div className="relative mt-2 h-2.5 rounded-full bg-white/[0.04]" aria-hidden="true">
            {truthRanges.map(([start, end]) => (
              <div
                key={start}
                className="absolute inset-y-0 rounded-full"
                style={{ left: pct(start / fps), width: pct((end + 1 - start) / fps), backgroundColor: CHART_COLORS.truth }}
              />
            ))}
          </div>
        ) : null}

        {/* Axis */}
        <div className="relative mt-2 h-4" aria-hidden="true">
          {ticks.map((tick) => (
            <span
              key={tick}
              className="absolute -translate-x-1/2 font-mono text-[0.65rem] text-fg-subtle first:translate-x-0"
              style={{ left: pct(tick) }}
            >
              {duration > 60 ? formatClock(tick).slice(0, 5) : `${tick}s`}
            </span>
          ))}
        </div>

        {/* Playhead */}
        <div className="pointer-events-none absolute bottom-7 top-1.5 w-0" style={{ left: `calc(0.75rem + (100% - 1.5rem) * ${time / duration})` }}>
          <div className="absolute inset-y-0 -left-px w-0.5 rounded-full bg-fg shadow-[0_0_10px_rgb(232_238_248/0.6)]" />
          <div className="absolute -left-[5px] -top-1 size-2.5 rounded-full bg-fg" />
        </div>

        <label htmlFor={sliderId} className="sr-only">
          Seek through the analysed footage
        </label>
        <input
          id={sliderId}
          type="range"
          min={0}
          max={duration}
          step={0.1}
          value={Math.min(time, duration)}
          onChange={(event) => onSeek(Number(event.target.value))}
          aria-valuetext={formatClock(time)}
          className="absolute inset-0 size-full cursor-pointer opacity-0"
        />
      </div>
    </div>
  );
}
