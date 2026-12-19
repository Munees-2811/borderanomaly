import type { CameraInfo, CameraLive } from "@/hooks/useSentinel";

interface BehaviorFeedProps {
  cameras: readonly CameraInfo[];
  live: Map<number, CameraLive>;
  onSelect: (camera: number) => void;
}

function utcTime(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Unknown time" : `${date.toISOString().slice(11, 19)} UTC`;
}

export function BehaviorFeed({ cameras, live, onSelect }: BehaviorFeedProps) {
  const events = cameras
    .flatMap((camera) => (camera.behaviorEvents ?? []).map((event) => ({ camera, event })))
    .sort((a, b) => Date.parse(b.event.at) - Date.parse(a.event.at))
    .slice(0, 12);

  if (!cameras.some((camera) => camera.source === "rtsp")) {
    return <p className="p-4 text-xs text-[#7f8fae]">Connect an RTSP camera gateway to enable person tracking and behavior signals.</p>;
  }

  if (events.length === 0) {
    return <p className="p-4 text-xs text-[#7f8fae]">No behavior signals yet. Events appear when a tracked person enters a configured zone or remains still.</p>;
  }

  return (
    <ol className="flex max-h-64 flex-col gap-2 overflow-y-auto p-3">
      {events.map(({ camera, event }) => {
        const score = live.get(camera.index);
        const description = event.kind === "zone_entry"
          ? `Entered ${event.zone ?? "a configured zone"}`
          : `Loitering · ${event.stationarySeconds.toFixed(0)}s stationary`;
        return (
          <li key={`${camera.gatewayId}-${event.id}`}>
            <button
              type="button"
              onClick={() => onSelect(camera.index)}
              className="flex w-full flex-col gap-1 rounded-lg border border-amber-300/20 bg-amber-300/[0.04] p-2.5 text-left hover:border-amber-300/40"
            >
              <span className="flex w-full items-center justify-between gap-2 text-xs text-white">
                <span className="truncate">{camera.label} · {description}</span>
                <span className="shrink-0 font-mono text-[0.62rem] text-[#9fb0cf]">P{event.trackId}</span>
              </span>
              <span className="font-mono text-[0.62rem] text-[#9fb0cf]">
                {utcTime(event.at)}{event.direction ? ` · moving ${event.direction}` : ""}
                {score?.z !== null && score?.z !== undefined
                  ? ` · latest PCA z ${score.z.toFixed(2)} (${score.anomalous ? "anomaly" : "routine"})`
                  : " · latest PCA score pending"}
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
