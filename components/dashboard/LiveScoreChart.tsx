"use client";

import { useId, useState } from "react";

import type { ScorePoint } from "@/hooks/useSentinel";

type Mode = "z" | "reconstruction";

interface LiveScoreChartProps {
  points: ScorePoint[];
  now: number;
  threshold: number;
  cameraLabel: string;
  windowSeconds?: number;
}

const W = 520;
const H = 210;
const M = { top: 14, right: 16, bottom: 30, left: 44 };

export function LiveScoreChart({ points, now, threshold, cameraLabel, windowSeconds = 60 }: LiveScoreChartProps) {
  const titleId = useId();
  const [mode, setMode] = useState<Mode>("z");
  const values = points.map((p) => (mode === "z" ? p.z : p.reconstructionError));
  const yMax = mode === "z" ? Math.max(threshold * 2, ...values, 1) : Math.max(...values, 0.01) * 1.15;
  const yMin = mode === "z" ? Math.min(-2, ...values) : 0;
  const end = Math.max(now, points[points.length - 1]?.t ?? 0);
  const start = end - windowSeconds * 1000;
  const x = (t: number) => M.left + ((t - start) / (end - start)) * (W - M.left - M.right);
  const y = (v: number) => H - M.bottom - ((v - yMin) / (yMax - yMin || 1)) * (H - M.top - M.bottom);

  const path = points.map((p, i) => `${i === 0 ? "M" : "L"}${x(p.t).toFixed(1)},${y(values[i]!).toFixed(1)}`).join(" ");
  const alertSegments: string[] = [];
  for (let i = 1; i < points.length; i += 1) {
    if (points[i]!.anomalous || points[i - 1]!.anomalous) {
      alertSegments.push(`M${x(points[i - 1]!.t).toFixed(1)},${y(values[i - 1]!).toFixed(1)} L${x(points[i]!.t).toFixed(1)},${y(values[i]!).toFixed(1)}`);
    }
  }
  const ticks = Array.from({ length: 5 }, (_, i) => yMin + ((yMax - yMin) * i) / 4);
  const latest = points[points.length - 1];

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div role="radiogroup" aria-label="Score shown" className="flex rounded-md border border-white/10 bg-black/30 p-0.5">
          {(
            [
              ["z", "Outlier score (z)"],
              ["reconstruction", "Reconstruction error"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={mode === value}
              onClick={() => setMode(value)}
              className={`rounded px-2 py-1 font-mono text-[0.66rem] ${mode === value ? "bg-sentinel-cyan/15 text-sentinel-cyan" : "text-[#7f8fae] hover:text-white"}`}
            >
              {label}
            </button>
          ))}
        </div>
        <span className="font-mono text-[0.66rem] text-[#7f8fae]">
          {cameraLabel} · last {windowSeconds}s
          {latest ? ` · now ${(mode === "z" ? latest.z : latest.reconstructionError).toFixed(2)}` : ""}
        </span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" role="img" aria-labelledby={titleId}>
        <title id={titleId}>
          {`${mode === "z" ? "Outlier score" : "PCA reconstruction error"} for ${cameraLabel} over the last ${windowSeconds} seconds. ${points.filter((p) => p.anomalous).length} anomalous segments.`}
        </title>
        {ticks.map((v) => (
          <g key={v}>
            <line x1={M.left} x2={W - M.right} y1={y(v)} y2={y(v)} stroke="rgb(148 163 184 / 0.1)" />
            <text x={M.left - 8} y={y(v) + 3} textAnchor="end" fontSize="10" fill="#7f8fae" className="font-mono">
              {mode === "z" ? v.toFixed(0) : v.toFixed(2)}
            </text>
          </g>
        ))}
        {[60, 45, 30, 15, 0].map((s) => (
          <text key={s} x={x(end - s * 1000)} y={H - 10} textAnchor="middle" fontSize="10" fill="#7f8fae" className="font-mono">
            {s === 0 ? "now" : `−${s}s`}
          </text>
        ))}
        {mode === "z" ? (
          <>
            <line x1={M.left} x2={W - M.right} y1={y(threshold)} y2={y(threshold)} stroke="#ff2a54" strokeOpacity="0.7" strokeDasharray="5 5" />
            <text x={W - M.right} y={y(threshold) - 5} textAnchor="end" fontSize="10" fill="#ff8aa0" className="font-mono">
              alert z &gt; {threshold}
            </text>
          </>
        ) : null}
        <path d={path} fill="none" stroke="#00f0ff" strokeWidth="1.8" strokeLinejoin="round" />
        <path d={alertSegments.join(" ")} fill="none" stroke="#ff2a54" strokeWidth="2.4" strokeLinecap="round" style={{ filter: "drop-shadow(0 0 4px rgb(255 42 84 / 0.8))" }} />
        {points.length === 0 ? (
          <text x={W / 2} y={H / 2} textAnchor="middle" fontSize="12" fill="#7f8fae">
            Waiting for the first analysed segment…
          </text>
        ) : null}
      </svg>
    </div>
  );
}
