import { Icon, type IconName } from "@/components/ui/Icon";
import { PED2_CATALOG } from "@/lib/dataset";
import type { SourceKind } from "@/lib/types";

const OPTIONS: readonly { value: SourceKind; title: string; description: string; icon: IconName }[] = [
  {
    value: "dataset",
    title: "Real CCTV · UCSD Ped2",
    description: `${PED2_CATALOG.testClips} real test videos with official anomaly labels. Routine learned from ${PED2_CATALOG.trainClips} normal-only videos.`,
    icon: "eye",
  },
  {
    value: "upload",
    title: "Your camera footage",
    description: "Analyse your own clips. Decoded in your browser — the video file is never uploaded.",
    icon: "upload",
  },
];

interface SourcePickerProps {
  value: SourceKind;
  disabled: boolean;
  onChange: (value: SourceKind) => void;
}

export function SourcePicker({ value, disabled, onChange }: SourcePickerProps) {
  return (
    <fieldset className="flex flex-col gap-3" disabled={disabled}>
      <legend className="mb-3 font-mono text-xs uppercase tracking-[0.14em] text-fg-subtle">Video source</legend>
      {OPTIONS.map((option) => {
        const checked = value === option.value;
        return (
          <label
            key={option.value}
            className={`relative flex cursor-pointer gap-3.5 rounded-xl border p-4 pr-10 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-signal-400 ${
              checked ? "border-signal-400/50 bg-signal-400/[0.07]" : "border-white/[0.08] bg-ink-950/40 hover:border-white/20"
            } ${disabled ? "cursor-not-allowed opacity-60" : ""}`}
          >
            <input
              type="radio"
              name="video-source"
              value={option.value}
              checked={checked}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            <span
              className={`flex size-10 shrink-0 items-center justify-center rounded-lg border ${
                checked ? "border-signal-400/40 bg-signal-400/10 text-signal-300" : "border-white/10 text-fg-muted"
              }`}
            >
              <Icon name={option.icon} className="size-5" />
            </span>
            <span className="flex min-w-0 flex-col gap-1">
              <span className="text-sm font-medium text-fg">{option.title}</span>
              <span className="text-xs leading-relaxed text-fg-muted">{option.description}</span>
            </span>
            <span
              aria-hidden="true"
              className={`absolute right-4 top-4 size-4 rounded-full border-2 ${
                checked ? "border-signal-400 bg-signal-400 shadow-[inset_0_0_0_3px_#0a1120]" : "border-white/25"
              }`}
            />
          </label>
        );
      })}
    </fieldset>
  );
}
