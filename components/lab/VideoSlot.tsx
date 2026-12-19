"use client";

import { useId, useState, type DragEvent } from "react";

import { Icon } from "@/components/ui/Icon";
import type { SelectedVideo } from "@/hooks/useAnalysis";
import { formatBytes, formatClock } from "@/lib/format";

interface VideoSlotProps {
  title: string;
  hint: string;
  optional?: boolean;
  video: SelectedVideo | null;
  disabled: boolean;
  onFile: (file: File | null) => void;
}

export function VideoSlot({ title, hint, optional = false, video, disabled, onFile }: VideoSlotProps) {
  const inputId = useId();
  const hintId = useId();
  const [dragging, setDragging] = useState(false);

  const onDrop = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    setDragging(false);
    if (disabled) return;
    const file = event.dataTransfer.files.item(0);
    if (file) onFile(file);
  };

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-sm font-medium text-fg">{title}</p>
        <span className={`font-mono text-[0.65rem] uppercase tracking-[0.12em] ${optional ? "text-fg-subtle" : "text-signal-300"}`}>
          {optional ? "Optional" : "Required"}
        </span>
      </div>
      <p id={hintId} className="text-xs leading-relaxed text-fg-subtle">
        {hint}
      </p>

      {video ? (
        <div className="flex items-start gap-3 rounded-xl border border-white/[0.08] bg-ink-950/40 p-3">
          <Icon name="film" className="mt-0.5 size-5 shrink-0 text-fg-muted" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm text-fg" title={video.file.name}>
              {video.file.name}
            </p>
            <p className="mt-0.5 font-mono text-xs text-fg-subtle">
              {formatBytes(video.file.size)} · {formatClock(video.durationSec)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onFile(null)}
            disabled={disabled}
            className="rounded-md p-1 text-fg-subtle hover:bg-white/[0.06] hover:text-fg"
            aria-label={`Remove ${title.toLowerCase()}`}
          >
            <Icon name="close" className="size-4" />
          </button>
        </div>
      ) : (
        <label
          htmlFor={inputId}
          onDragOver={(event) => {
            event.preventDefault();
            if (!disabled) setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          className={`flex cursor-pointer items-center gap-3 rounded-xl border border-dashed px-4 py-4 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-signal-400 ${
            dragging ? "border-signal-400 bg-signal-400/[0.08]" : "border-white/15 bg-ink-950/40 hover:border-white/30"
          } ${disabled ? "pointer-events-none opacity-60" : ""}`}
        >
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-signal-300">
            <Icon name="upload" className="size-4" />
          </span>
          <span className="flex flex-col">
            <span className="text-sm text-fg">Drop a clip or browse</span>
            <span className="text-xs text-fg-subtle">MP4, WebM or MOV</span>
          </span>
          <input
            id={inputId}
            type="file"
            accept="video/*"
            className="sr-only"
            disabled={disabled}
            aria-describedby={hintId}
            onChange={(event) => {
              onFile(event.target.files?.item(0) ?? null);
              event.target.value = "";
            }}
          />
        </label>
      )}
    </div>
  );
}
