import Image from "next/image";

import { PED2_CATALOG, clipLabel } from "@/lib/dataset";
import { formatPercent } from "@/lib/format";

interface DatasetClipPickerProps {
  value: string;
  disabled: boolean;
  onChange: (clipId: string) => void;
}

export function DatasetClipPicker({ value, disabled, onChange }: DatasetClipPickerProps) {
  return (
    <fieldset disabled={disabled} className="flex flex-col gap-3">
      <legend className="mb-1 font-mono text-xs uppercase tracking-[0.14em] text-fg-subtle">Test video</legend>
      <p className="-mt-1 mb-1 flex items-center gap-2 text-xs text-fg-subtle">
        <span className="h-1 w-5 rounded-full bg-anomaly" aria-hidden="true" />
        share of frames labelled anomalous
      </p>
      <div className="grid grid-cols-3 gap-2">
        {PED2_CATALOG.clips.map((clip) => {
          const checked = clip.id === value;
          const share = clip.anomalousFrames / clip.frames;
          return (
            <label
              key={clip.id}
              className={`group relative cursor-pointer overflow-hidden rounded-lg border transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-signal-400 ${
                checked ? "border-signal-400 ring-1 ring-signal-400/60" : "border-white/10 hover:border-white/30"
              } ${disabled ? "cursor-not-allowed opacity-60" : ""}`}
            >
              <input
                type="radio"
                name="dataset-clip"
                value={clip.id}
                checked={checked}
                onChange={() => onChange(clip.id)}
                className="sr-only"
                aria-label={`${clipLabel(clip.id)}: ${clip.frames} frames, ${formatPercent(share, 0)} labelled anomalous`}
              />
              <span className="relative block aspect-[3/2] bg-ink-950">
                <Image
                  src={clip.poster}
                  alt=""
                  fill
                  sizes="120px"
                  className={`object-cover transition-[filter,opacity] ${checked ? "" : "opacity-75 grayscale group-hover:opacity-100"}`}
                />
              </span>
              <span className="flex items-center justify-between gap-1 bg-ink-950/90 px-1.5 py-1 font-mono text-[0.62rem] text-fg-muted">
                <span className={checked ? "text-fg" : ""}>{clipLabel(clip.id)}</span>
                <span className="h-1 w-6 overflow-hidden rounded-full bg-ink-600" aria-hidden="true">
                  <span className="block h-full bg-anomaly" style={{ width: `${share * 100}%` }} />
                </span>
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
