import { Icon } from "@/components/ui/Icon";
import { formatRange } from "@/lib/format";
import type { AnomalyEvent } from "@/lib/types";

interface EventListProps {
  events: AnomalyEvent[];
  activeTime: number;
  onSeek: (seconds: number) => void;
}

export function EventList({ events, activeTime, onSeek }: EventListProps) {
  if (events.length === 0) {
    return (
      <p className="rounded-xl border border-white/[0.08] bg-ink-950/40 p-4 text-sm text-fg-muted">
        No alerts at the current settings. Lower the anomaly z-threshold to increase sensitivity.
      </p>
    );
  }

  return (
    <ol className="flex max-h-[26rem] flex-col gap-2 overflow-y-auto pr-1">
      {events.map((event) => {
        const active = activeTime >= event.startSec && activeTime < event.endSec;
        return (
          <li key={event.id}>
            <button
              type="button"
              onClick={() => onSeek(event.startSec)}
              aria-current={active ? "true" : undefined}
              className={`flex w-full items-center gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                active ? "border-anomaly/60 bg-anomaly/[0.1]" : "border-white/[0.08] bg-ink-950/40 hover:border-anomaly/40"
              }`}
            >
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-anomaly/15 font-mono text-sm font-semibold text-anomaly-soft">
                {event.id}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-mono text-sm text-fg">{formatRange(event.startSec, event.endSec)}</span>
                <span className="block text-xs text-fg-muted">
                  {event.segments.length} segment{event.segments.length === 1 ? "" : "s"} · peak z {event.peakScore.toFixed(2)}
                </span>
              </span>
              <Icon name="play" className="size-4 shrink-0 text-fg-subtle" />
            </button>
          </li>
        );
      })}
    </ol>
  );
}
