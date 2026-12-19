"use client";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";

import type { LivePoint } from "@/hooks/useSentinel";

interface PcaSubspace3DProps {
  baseline: [number, number, number, number][];
  centroids: [number, number, number][];
  livePoints: LivePoint[];
  explainedRatio: number[];
}

const CYAN = [0, 240, 255] as const;
const RED = [255, 42, 84] as const;
const MAX_RADIUS = 1.7;
/** Vector lines are drawn for the most recent anomalies only, to keep the view readable. */
const MAX_ALERT_LINES = 20;

type Vec3 = [number, number, number];

function sprite(rgb: readonly number[], size: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const context = canvas.getContext("2d")!;
  const gradient = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, `rgba(255,255,255,0.95)`);
  gradient.addColorStop(0.25, `rgba(${rgb.join(",")},0.9)`);
  gradient.addColorStop(1, `rgba(${rgb.join(",")},0)`);
  context.fillStyle = gradient;
  context.fillRect(0, 0, size, size);
  return canvas;
}

/** Robust per-axis scale so the routine cloud fills the cube (2nd–98th percentile). */
function axisScale(points: Vec3[]): Vec3 {
  return [0, 1, 2].map((axis) => {
    const values = points.map((p) => p[axis]!).sort((a, b) => a - b);
    const lo = values[Math.floor(values.length * 0.02)] ?? -1;
    const hi = values[Math.floor(values.length * 0.98)] ?? 1;
    return Math.max(Math.abs(lo), Math.abs(hi), 1e-6);
  }) as Vec3;
}

function normalise(point: Vec3, scale: Vec3): Vec3 {
  const p: Vec3 = [point[0] / scale[0], point[1] / scale[1], point[2] / scale[2]];
  const r = Math.hypot(...p);
  return r > MAX_RADIUS ? (p.map((v) => (v / r) * MAX_RADIUS) as Vec3) : p;
}

export function PcaSubspace3D({ baseline, centroids, livePoints, explainedRatio }: PcaSubspace3DProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const helpId = useId();
  const [rotate, setRotate] = useState(true);
  const [filter, setFilter] = useState(false);
  const view = useRef({ yaw: 0.7, pitch: 0.42, dragging: false, lastX: 0, lastY: 0 });
  const dataRef = useRef({ livePoints, filter });

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) setRotate(false);
  }, []);

  useEffect(() => {
    dataRef.current = { livePoints, filter };
  }, [livePoints, filter]);

  const scale = useMemo(() => axisScale(baseline.map(([x, y, z]) => [x, y, z])), [baseline]);
  const baselineNorm = useMemo(() => baseline.map(([x, y, z, label]) => ({ p: normalise([x, y, z], scale), noise: label === -1 })), [baseline, scale]);
  const centroidNorm = useMemo(() => centroids.map((c) => normalise(c, scale)), [centroids, scale]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext("2d");
    if (!context) return;
    const cyanSprite = sprite(CYAN, 24);
    const redSprite = sprite(RED, 40);
    let frame = 0;
    let previous = performance.now();
    let visible = true;

    const resize = () => {
      const ratio = window.devicePixelRatio || 1;
      canvas.width = Math.round(canvas.clientWidth * ratio);
      canvas.height = Math.round(canvas.clientHeight * ratio);
    };
    resize();
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(canvas);
    const visibility = new IntersectionObserver((entries) => {
      visible = entries.some((entry) => entry.isIntersecting);
    });
    visibility.observe(canvas);

    const draw = (time: number) => {
      frame = requestAnimationFrame(draw);
      const dt = Math.min(0.05, (time - previous) / 1000);
      previous = time;
      if (!visible) return;
      const v = view.current;
      if (rotate && !v.dragging) v.yaw += dt * 0.18;

      const { width, height } = canvas;
      const focal = Math.min(width, height) * 0.95;
      const cy = Math.cos(v.yaw);
      const sy = Math.sin(v.yaw);
      const cp = Math.cos(v.pitch);
      const sp = Math.sin(v.pitch);
      const project = ([x, y, z]: Vec3) => {
        const x1 = x * cy - z * sy;
        const z1 = x * sy + z * cy;
        const y1 = y * cp - z1 * sp;
        const z2 = y * sp + z1 * cp;
        const depth = 4.2 + z2;
        return { x: width / 2 + (x1 * focal) / depth, y: height / 2 - (y1 * focal) / depth, depth };
      };

      context.clearRect(0, 0, width, height);
      const ratio = window.devicePixelRatio || 1;

      // Cube and axes.
      context.lineWidth = 1 * ratio;
      context.strokeStyle = "rgba(0,240,255,0.10)";
      const corners: Vec3[] = [];
      for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) corners.push([x, y, z]);
      const edges: [number, number][] = [[0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3], [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7]];
      context.beginPath();
      for (const [a, b] of edges) {
        const pa = project(corners[a]!);
        const pb = project(corners[b]!);
        context.moveTo(pa.x, pa.y);
        context.lineTo(pb.x, pb.y);
      }
      context.stroke();
      context.font = `${10 * ratio}px var(--font-geist-mono), monospace`;
      context.fillStyle = "rgba(160,178,210,0.85)";
      (["PC1", "PC2", "PC3"] as const).forEach((label, axis) => {
        const end: Vec3 = [0, 0, 0];
        end[axis] = 1.15;
        const p = project(end);
        context.fillText(`${label} ${((explainedRatio[axis] ?? 0) * 100).toFixed(1)}%`, p.x + 4, p.y);
      });

      const { livePoints: live, filter: onlyAnomalies } = dataRef.current;
      type Drawable = { x: number; y: number; depth: number; kind: "base" | "noise" | "live" | "alert" };
      const drawables: Drawable[] = [];
      if (!onlyAnomalies) {
        for (const point of baselineNorm) drawables.push({ ...project(point.p), kind: point.noise ? "noise" : "base" });
      }
      const now = live.length ? live[live.length - 1]!.t : 0;
      const alertLines: { from: ReturnType<typeof project>; to: ReturnType<typeof project>; age: number }[] = [];
      for (const point of live) {
        if (onlyAnomalies && !point.anomalous) continue;
        const projected = project(normalise(point.pc, scale));
        drawables.push({ ...projected, kind: point.anomalous ? "alert" : "live" });
        if (point.anomalous) {
          const centroid = centroidNorm[point.nearestCluster] ?? centroidNorm[0];
          if (centroid) alertLines.push({ from: projected, to: project(centroid), age: (now - point.t) / 1000 });
        }
      }
      drawables.sort((a, b) => b.depth - a.depth);

      for (const line of alertLines.slice(-MAX_ALERT_LINES)) {
        context.strokeStyle = `rgba(255,42,84,${Math.max(0.08, 0.55 - line.age * 0.03)})`;
        context.lineWidth = 1.2 * ratio;
        context.beginPath();
        context.moveTo(line.from.x, line.from.y);
        context.lineTo(line.to.x, line.to.y);
        context.stroke();
      }

      for (const d of drawables) {
        const s = (12 / d.depth) * ratio;
        if (d.kind === "base") {
          context.globalAlpha = 0.55;
          context.drawImage(cyanSprite, d.x - s, d.y - s, s * 2, s * 2);
        } else if (d.kind === "noise") {
          context.globalAlpha = 0.35;
          context.fillStyle = "#6c7b99";
          context.fillRect(d.x - s * 0.25, d.y - s * 0.25, s * 0.5, s * 0.5);
        } else if (d.kind === "live") {
          context.globalAlpha = 1;
          context.drawImage(cyanSprite, d.x - s * 1.5, d.y - s * 1.5, s * 3, s * 3);
        } else {
          context.globalAlpha = 1;
          context.drawImage(redSprite, d.x - s * 2.4, d.y - s * 2.4, s * 4.8, s * 4.8);
        }
      }
      context.globalAlpha = 1;
    };
    frame = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      visibility.disconnect();
    };
  }, [baselineNorm, centroidNorm, explainedRatio, rotate, scale]);

  const onPointerDown = (event: PointerEvent<HTMLCanvasElement>) => {
    view.current.dragging = true;
    view.current.lastX = event.clientX;
    view.current.lastY = event.clientY;
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const onPointerMove = (event: PointerEvent<HTMLCanvasElement>) => {
    const v = view.current;
    if (!v.dragging) return;
    v.yaw += (event.clientX - v.lastX) * 0.01;
    v.pitch = Math.max(-1.3, Math.min(1.3, v.pitch + (event.clientY - v.lastY) * 0.01));
    v.lastX = event.clientX;
    v.lastY = event.clientY;
  };
  const onPointerUp = () => {
    view.current.dragging = false;
  };
  const onKeyDown = (event: KeyboardEvent<HTMLCanvasElement>) => {
    const v = view.current;
    const step = 0.12;
    if (event.key === "ArrowLeft") v.yaw -= step;
    else if (event.key === "ArrowRight") v.yaw += step;
    else if (event.key === "ArrowUp") v.pitch = Math.max(-1.3, v.pitch - step);
    else if (event.key === "ArrowDown") v.pitch = Math.min(1.3, v.pitch + step);
    else return;
    event.preventDefault();
  };

  const anomalies = livePoints.filter((p) => p.anomalous).length;

  return (
    <div className="relative h-full min-h-[22rem]">
      <canvas
        ref={canvasRef}
        tabIndex={0}
        role="img"
        aria-label={`3-D PCA subspace: ${baseline.length} routine footage points, ${livePoints.length} live segments of which ${anomalies} are anomalous outliers.`}
        aria-describedby={helpId}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onKeyDown={onKeyDown}
        className="absolute inset-0 size-full cursor-grab touch-none active:cursor-grabbing"
      />
      <p id={helpId} className="sr-only">
        Drag or use the arrow keys to rotate the view.
      </p>

      <ul className="pointer-events-none absolute left-3 top-3 flex flex-col gap-1.5 font-mono text-[0.68rem]">
        <li className="flex items-center gap-2 rounded border border-sentinel-cyan/40 bg-[#06121c]/80 px-2 py-1 text-[#bdfbff]">
          <span className="size-2 rounded-full bg-sentinel-cyan shadow-[0_0_8px_#00f0ff]" aria-hidden="true" />
          Routine activity · HDBSCAN clusters
        </li>
        <li className="flex items-center gap-2 rounded border border-sentinel-red/50 bg-[#1c0710]/80 px-2 py-1 text-[#ffc2ce]">
          <span className="size-2 rounded-full bg-sentinel-red shadow-[0_0_8px_#ff2a54]" aria-hidden="true" />
          Anomalous crossing (−1) · {anomalies} live
        </li>
      </ul>

      <div className="absolute bottom-3 right-3 flex flex-col gap-2 rounded-lg border border-white/10 bg-[#0a1120]/85 p-3 backdrop-blur">
        {(
          [
            ["ROTATE", rotate, setRotate, "Auto-rotate the subspace"],
            ["FILTER", filter, setFilter, "Show anomalous outliers only"],
          ] as const
        ).map(([label, value, setter, description]) => (
          <label key={label} className="flex cursor-pointer items-center justify-between gap-4 font-mono text-[0.7rem] text-[#c5d1e6]">
            <span title={description}>{label}</span>
            <button
              type="button"
              role="switch"
              aria-checked={value}
              aria-label={description}
              onClick={() => setter(!value)}
              className={`relative h-5 w-9 rounded-full border transition-colors ${value ? "border-sentinel-cyan/60 bg-sentinel-cyan/30" : "border-white/15 bg-white/[0.06]"}`}
            >
              <span className={`absolute top-0.5 size-3.5 rounded-full transition-[left] ${value ? "left-[1.1rem] bg-sentinel-cyan" : "left-0.5 bg-[#7f8fae]"}`} />
            </button>
          </label>
        ))}
      </div>
    </div>
  );
}
