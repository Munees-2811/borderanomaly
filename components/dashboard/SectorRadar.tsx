import type { CameraInfo } from "@/hooks/useSentinel";

interface SectorRadarProps {
  cameras: readonly CameraInfo[];
  slots: number[];
  alertCameras: Set<number>;
  onSelect: (camera: number) => void;
}

const SIZE = 300;
const CENTER = SIZE / 2;

/** Schematic perimeter line through the sector; camera nodes are spaced evenly along it. */
const BORDER_POINTS: [number, number][] = [
  [62, 18], [78, 52], [70, 86], [96, 112], [118, 128], [128, 158], [150, 176], [176, 188], [188, 216], [212, 236], [236, 252], [250, 284],
];

function pathFrom(points: [number, number][]): string {
  return points.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x},${y}`).join(" ");
}

export function SectorRadar({ cameras, slots, alertCameras, onSelect }: SectorRadarProps) {
  const nodes = cameras.map((camera, i) => ({ camera, point: BORDER_POINTS[i % BORDER_POINTS.length]! }));
  const alerts = cameras.filter((camera) => alertCameras.has(camera.index));

  return (
    <div className="flex flex-col gap-3 p-3">
      <div className="relative mx-auto w-full max-w-[22rem]">
        <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="block w-full" role="group" aria-label="Border sector radar with camera nodes">
          <defs>
            <radialGradient id="radar-bg" cx="50%" cy="50%" r="50%">
              <stop offset="0" stopColor="#0f2236" />
              <stop offset="1" stopColor="#0a1322" />
            </radialGradient>
            <linearGradient id="radar-sweep" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor="#00f0ff" stopOpacity="0" />
              <stop offset="1" stopColor="#00f0ff" stopOpacity="0.28" />
            </linearGradient>
          </defs>
          <rect width={SIZE} height={SIZE} rx="12" fill="url(#radar-bg)" />
          {[40, 80, 120, 140].map((r) => (
            <circle key={r} cx={CENTER} cy={CENTER} r={r} fill="none" stroke="#00f0ff" strokeOpacity="0.12" />
          ))}
          <line x1={CENTER} y1="10" x2={CENTER} y2={SIZE - 10} stroke="#00f0ff" strokeOpacity="0.08" />
          <line x1="10" y1={CENTER} x2={SIZE - 10} y2={CENTER} stroke="#00f0ff" strokeOpacity="0.08" />
          <g className="origin-center motion-safe:animate-sweep" style={{ transformOrigin: `${CENTER}px ${CENTER}px` }} aria-hidden="true">
            <path d={`M${CENTER},${CENTER} L${CENTER + 140},${CENTER} A140,140 0 0,0 ${CENTER + 121},${CENTER - 70} Z`} fill="url(#radar-sweep)" />
          </g>

          <path d={pathFrom(BORDER_POINTS)} fill="none" stroke="#3fd0e8" strokeOpacity="0.55" strokeWidth="2.5" strokeLinejoin="round" />
          <path d={pathFrom(BORDER_POINTS)} fill="none" stroke="#3fd0e8" strokeOpacity="0.15" strokeWidth="9" strokeLinejoin="round" />
          <text x="18" y="292" fontSize="9" fill="#6c7b99" className="font-mono">
            PERIMETER (SCHEMATIC)
          </text>

          {nodes.map(({ camera, point: [x, y] }) => {
            const alert = alertCameras.has(camera.index);
            const inView = slots.includes(camera.index);
            const color = alert ? "#ff2a54" : inView ? "#00f0ff" : "#4b5a7a";
            return (
              <g
                key={camera.index}
                role="button"
                tabIndex={0}
                aria-label={`${camera.label}${alert ? ", anomaly active" : inView ? ", in view" : ", standby"}`}
                onClick={() => onSelect(camera.index)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    onSelect(camera.index);
                  }
                }}
                className="cursor-pointer outline-none [&:focus-visible>circle:last-of-type]:stroke-white"
              >
                {alert ? (
                  <circle cx={x} cy={y} r="7" fill="#ff2a54" opacity="0.5" className="motion-safe:animate-pulse-ring" style={{ transformOrigin: `${x}px ${y}px` }} />
                ) : null}
                <circle cx={x} cy={y} r="11" fill="transparent" />
                <circle cx={x} cy={y} r={inView || alert ? 5.5 : 4} fill={color} stroke="#0a1322" strokeWidth="2" />
                <text x={x + 9} y={y + 3} fontSize="8.5" fill={alert ? "#ff8aa0" : inView ? "#9ff8ff" : "#6c7b99"} className="font-mono">
                  {camera.label.replace("CAM ", "C")}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      <p className="text-center font-mono text-[0.68rem] text-[#7f8fae]" aria-live="polite">
        {alerts.length ? `Active: ${alerts.map((c) => c.label).join(", ")}` : "No active anomalies in sector"}
      </p>
    </div>
  );
}
