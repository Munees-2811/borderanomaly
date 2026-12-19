"use client";

import { useId, type ReactNode } from "react";

import { Icon } from "@/components/ui/Icon";
import type { AnalysisParams } from "@/lib/types";

interface RangeFieldProps {
  label: string;
  hint: string;
  value: number;
  min: number;
  max: number;
  step: number;
  disabled: boolean;
  display: (value: number) => string;
  onChange: (value: number) => void;
}

function RangeField({ label, hint, value, min, max, step, disabled, display, onChange }: RangeFieldProps) {
  const id = useId();
  const hintId = useId();
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-sm text-fg">
          {label}
        </label>
        <output htmlFor={id} className="font-mono text-sm text-signal-300">
          {display(value)}
        </output>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        aria-describedby={hintId}
        aria-valuetext={display(value)}
        onChange={(event) => onChange(Number(event.target.value))}
        className="h-1.5 w-full cursor-pointer disabled:cursor-not-allowed"
      />
      <p id={hintId} className="text-xs leading-relaxed text-fg-subtle">
        {hint}
      </p>
    </div>
  );
}

function Group({ title, note, disabled = false, children }: { title: string; note?: string; disabled?: boolean; children: ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-5" disabled={disabled}>
      <legend className="mb-4 font-mono text-xs uppercase tracking-[0.14em] text-fg-subtle">{title}</legend>
      {note ? (
        <p className="-mt-2 flex gap-2 rounded-lg border border-white/[0.07] bg-ink-950/50 p-2.5 text-xs leading-relaxed text-fg-muted">
          <Icon name="info" className="mt-px size-3.5 shrink-0 text-fg-subtle" />
          {note}
        </p>
      ) : null}
      {children}
    </fieldset>
  );
}

interface ParameterPanelProps {
  params: AnalysisParams;
  disabled: boolean;
  /** Dataset mode uses precomputed features, so segmentation is fixed. */
  fixedSegmentation: boolean;
  onChange: (params: Partial<AnalysisParams>) => void;
  onReset: () => void;
}

export function ParameterPanel({ params, disabled, fixedSegmentation, onChange, onReset }: ParameterPanelProps) {
  return (
    <div className="flex flex-col gap-8">
      <Group
        title="Stage 01 · Segmentation"
        disabled={fixedSegmentation}
        note={fixedSegmentation ? "Fixed at 8-frame windows, stride 2 (0.8 s at 10 fps) to match the precomputed dataset features." : undefined}
      >
        <RangeField
          label="Window length"
          hint="Frames per analysis segment. Longer windows smooth motion, shorter ones react faster."
          value={fixedSegmentation ? 8 : params.window}
          min={4}
          max={16}
          step={1}
          disabled={disabled || fixedSegmentation}
          display={(v) => `${v} frames`}
          onChange={(window) => onChange({ window })}
        />
        <RangeField
          label="Stride"
          hint="Frames between consecutive segment starts. Smaller strides give finer timelines."
          value={fixedSegmentation ? 2 : params.stride}
          min={1}
          max={8}
          step={1}
          disabled={disabled || fixedSegmentation}
          display={(v) => `${v} frame${v === 1 ? "" : "s"}`}
          onChange={(stride) => onChange({ stride })}
        />
      </Group>

      <Group title="Stage 02 · PCA">
        <RangeField
          label="Variance to retain"
          hint="PCA keeps the fewest components whose cumulative explained variance reaches this target."
          value={params.varianceThreshold}
          min={0.7}
          max={0.99}
          step={0.01}
          disabled={disabled}
          display={(v) => `${Math.round(v * 100)}%`}
          onChange={(varianceThreshold) => onChange({ varianceThreshold })}
        />
      </Group>

      <Group title="Stage 03 · HDBSCAN clustering">
        <RangeField
          label="Minimum cluster size"
          hint="Smallest group of routine segments HDBSCAN accepts as a cluster. Sparser points become noise (−1)."
          value={params.minClusterSize}
          min={5}
          max={100}
          step={1}
          disabled={disabled}
          display={(v) => `${v} segments`}
          onChange={(minClusterSize) => onChange({ minClusterSize })}
        />
        <RangeField
          label="Outlier threshold (z)"
          hint="Robust z-score of the distance to routine clusters above which a segment is labelled −1. Higher = fewer false alarms."
          value={params.zThreshold}
          min={1}
          max={8}
          step={0.1}
          disabled={disabled}
          display={(v) => v.toFixed(1)}
          onChange={(zThreshold) => onChange({ zThreshold })}
        />
      </Group>

      <button
        type="button"
        suppressHydrationWarning
        onClick={onReset}
        disabled={disabled}
        className="inline-flex w-fit items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-fg-muted transition-colors hover:bg-white/[0.05] hover:text-fg disabled:opacity-50"
      >
        <Icon name="reset" className="size-4" />
        Restore defaults
      </button>
    </div>
  );
}
