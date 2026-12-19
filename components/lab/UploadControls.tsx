"use client";

import { useId } from "react";

import type { SelectedVideo, VideoRole } from "@/hooks/useAnalysis";
import { formatClock } from "@/lib/format";
import { MAX_ANALYSIS_FRAMES, SAMPLING_RATES, type SamplingRate } from "@/lib/video/extractFrames";

import { VideoSlot } from "./VideoSlot";

interface UploadControlsProps {
  videos: Record<VideoRole, SelectedVideo | null>;
  samplingRate: SamplingRate;
  disabled: boolean;
  onFile: (role: VideoRole, file: File | null) => void;
  onSamplingRate: (rate: SamplingRate) => void;
}

export function UploadControls({ videos, samplingRate, disabled, onFile, onSamplingRate }: UploadControlsProps) {
  const rateId = useId();
  const maxSeconds = MAX_ANALYSIS_FRAMES / samplingRate;
  const longest = Math.max(videos.reference?.durationSec ?? 0, videos.monitor?.durationSec ?? 0);

  return (
    <div className="flex flex-col gap-6">
      <VideoSlot
        title="Routine reference footage"
        hint="A clip from the same camera showing only normal activity. The routine model is learned from it. Without it, the monitored clip is clustered on its own."
        optional
        video={videos.reference}
        disabled={disabled}
        onFile={(file) => onFile("reference", file)}
      />
      <VideoSlot
        title="Footage to monitor"
        hint="The clip to scan for anomalous activity."
        video={videos.monitor}
        disabled={disabled}
        onFile={(file) => onFile("monitor", file)}
      />

      <div className="flex flex-col gap-2">
        <label htmlFor={rateId} className="flex items-center justify-between text-sm text-fg">
          Sampling rate
          <span className="font-mono text-xs text-fg-subtle">frames / second</span>
        </label>
        <select
          id={rateId}
          value={samplingRate}
          disabled={disabled}
          onChange={(event) => onSamplingRate(Number(event.target.value) as SamplingRate)}
          className="h-10 rounded-lg border border-white/10 bg-ink-950/70 px-3 text-sm text-fg"
        >
          {SAMPLING_RATES.map((rate) => (
            <option key={rate} value={rate}>
              {rate} fps — up to {Math.round(MAX_ANALYSIS_FRAMES / rate)} s per clip
            </option>
          ))}
        </select>
        {longest > maxSeconds ? (
          <p className="text-xs text-caution">
            Only the first {formatClock(maxSeconds).slice(0, 5)} of each clip will be analysed at this rate.
          </p>
        ) : null}
      </div>
    </div>
  );
}
