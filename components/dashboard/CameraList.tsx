import type { CameraInfo } from "@/hooks/useSentinel";

interface CameraListProps {
  cameras: readonly CameraInfo[];
  slots: number[];
  focusedSlot: number;
  alertCameras: Set<number>;
  onSelect: (camera: number) => void;
  onRemove?: (camera: number) => void;
}

export function CameraList({ cameras, slots, focusedSlot, alertCameras, onSelect, onRemove }: CameraListProps) {
  return (
    <div className="flex flex-col gap-2 p-3">
      <p className="px-1 text-[0.7rem] text-[#7f8fae]">
        Select a camera to show it in the focused slot (slot {focusedSlot + 1}).
      </p>
      <ul className="grid grid-cols-2 gap-1.5" aria-label="Cameras">
        {cameras.map((camera) => {
          const slot = slots.indexOf(camera.index);
          const alert = alertCameras.has(camera.index);
          const status = alert ? "ALERT" : slot >= 0 ? `IN VIEW · ${slot + 1}` : "STANDBY";
          return (
            <li key={camera.index} className="flex items-stretch gap-1">
              <button
                type="button"
                onClick={() => onSelect(camera.index)}
                aria-pressed={slot >= 0}
                aria-label={`${camera.label}, ${status.toLowerCase()}`}
                className={`flex min-w-0 flex-1 items-center justify-between gap-2 rounded-md border px-2.5 py-2 font-mono text-[0.7rem] transition-colors ${
                  slot === focusedSlot
                    ? "border-sentinel-cyan/50 bg-sentinel-cyan/[0.07]"
                    : "border-white/[0.06] bg-white/[0.02] hover:border-white/20"
                }`}
              >
                <span className="flex min-w-0 items-center gap-2 text-[#d6e0f0]">
                  <span
                    aria-hidden="true"
                    className={`size-2 shrink-0 rounded-full ${alert ? "bg-sentinel-red motion-safe:animate-pulse" : slot >= 0 ? "bg-sentinel-cyan" : "bg-[#3a4766]"}`}
                  />
                  <span className="truncate">{camera.label}</span>
                </span>
                <span className={`shrink-0 ${alert ? "text-sentinel-red" : slot >= 0 ? "text-sentinel-cyan" : "text-[#6c7b99]"}`}>{status}</span>
              </button>
              {camera.removable && onRemove ? (
                <button
                  type="button"
                  onClick={() => onRemove(camera.index)}
                  aria-label={`Remove ${camera.label}`}
                  title={`Remove ${camera.label}`}
                  className="rounded-md border border-white/[0.06] bg-white/[0.02] px-2 font-mono text-[0.68rem] text-[#7f8fae] hover:border-sentinel-red/40 hover:text-sentinel-red"
                >
                  ✕
                </button>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
