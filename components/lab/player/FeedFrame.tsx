import type { ReactNode } from "react";

import { Icon } from "@/components/ui/Icon";
import { formatClock } from "@/lib/format";
import type { NormalisedBox } from "@/lib/types";

export interface TruthOverlay {
  anomalous: boolean;
  boxes: NormalisedBox[];
}

interface FeedFrameProps {
  cameraLabel: string;
  aspect: number;
  time: number;
  duration: number;
  modelAnomalous: boolean;
  cluster: number | null;
  truth: TruthOverlay | null;
  showTruth: boolean;
  onToggleTruth: () => void;
  playing: boolean;
  onToggle: () => void;
  children: ReactNode;
}

/** Shared CCTV chrome: HUD, model alert state, optional ground-truth overlay and transport controls. */
export function FeedFrame({
  cameraLabel,
  aspect,
  time,
  duration,
  modelAnomalous,
  cluster,
  truth,
  showTruth,
  onToggleTruth,
  playing,
  onToggle,
  children,
}: FeedFrameProps) {
  return (
    <div className="flex flex-col gap-3">
      <div
        className={`relative overflow-hidden rounded-xl border bg-black transition-[border-color,box-shadow] duration-300 ${
          modelAnomalous ? "border-anomaly/70 shadow-[0_0_0_1px_rgb(240_96_95/0.4),0_0_40px_-8px_rgb(240_96_95/0.55)]" : "border-white/10"
        }`}
        style={{ aspectRatio: aspect }}
      >
        {children}

        {truth && showTruth
          ? truth.boxes.map((box, i) => (
              <div
                key={i}
                aria-hidden="true"
                className="pointer-events-none absolute rounded-sm border-2 border-dashed border-caution shadow-[0_0_12px_rgb(245_181_68/0.5)]"
                style={{ left: `${box[0] * 100}%`, top: `${box[1] * 100}%`, width: `${box[2] * 100}%`, height: `${box[3] * 100}%` }}
              >
                <span className="absolute -top-5 left-0 whitespace-nowrap rounded bg-caution px-1 font-mono text-[0.6rem] font-semibold uppercase text-ink-950">
                  Labelled anomaly
                </span>
              </div>
            ))
          : null}

        <div className="cctv-scanlines pointer-events-none absolute inset-0" />
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_60%,rgb(0_0_0/0.5))]" />

        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-2.5 font-mono text-[0.62rem] uppercase tracking-[0.12em] sm:p-3 sm:text-[0.7rem]">
          <span className="flex items-center gap-2 rounded-md bg-black/60 px-2 py-1 text-white/85 backdrop-blur-sm">
            <span className={`size-1.5 rounded-full ${playing ? "bg-anomaly" : "bg-white/50"}`} />
            {cameraLabel}
          </span>
          <span className="rounded-md bg-black/60 px-2 py-1 tabular-nums text-white/85 backdrop-blur-sm">{formatClock(time)}</span>
        </div>

        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-wrap items-end justify-between gap-2 p-2.5 sm:p-3">
          <span
            className={`flex items-center gap-1.5 rounded-md px-2 py-1 font-mono text-[0.62rem] font-semibold uppercase tracking-[0.1em] sm:text-[0.7rem] ${
              modelAnomalous ? "bg-anomaly text-[#1a0b0b]" : "bg-routine/90 text-[#04121f]"
            }`}
          >
            <Icon name={modelAnomalous ? "alert" : "shield"} className="size-3.5" />
            {modelAnomalous ? "Alert · anomalous" : "Routine"}
            {cluster !== null && !modelAnomalous ? ` · C${cluster + 1}` : ""}
          </span>
          {truth ? (
            <span
              className={`rounded-md px-2 py-1 font-mono text-[0.62rem] uppercase tracking-[0.1em] backdrop-blur-sm sm:text-[0.7rem] ${
                truth.anomalous ? "bg-caution/90 text-ink-950" : "bg-black/60 text-white/80"
              }`}
            >
              Label: {truth.anomalous ? "anomaly" : "normal"}
            </span>
          ) : null}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={onToggle}
          aria-label={playing ? "Pause video" : "Play video"}
          className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-fg text-ink-950 transition-transform hover:scale-105 active:scale-95"
        >
          <Icon name={playing ? "pause" : "play"} className="size-4 fill-current" />
        </button>
        <p className="font-mono text-xs tabular-nums text-fg-muted">
          <span className="text-fg">{formatClock(time)}</span> / {formatClock(duration)}
        </p>
        {truth ? (
          <button
            type="button"
            onClick={onToggleTruth}
            aria-pressed={showTruth}
            className={`ml-auto inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs transition-colors ${
              showTruth ? "border-caution/50 bg-caution/10 text-caution" : "border-white/10 text-fg-muted hover:text-fg"
            }`}
          >
            <span className={`size-2 rounded-sm border border-dashed ${showTruth ? "border-caution" : "border-fg-subtle"}`} aria-hidden="true" />
            Ground-truth boxes
          </button>
        ) : null}
      </div>
    </div>
  );
}
