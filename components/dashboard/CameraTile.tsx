"use client";

import { useEffect, useRef, useState } from "react";

import { Icon } from "@/components/ui/Icon";
import type { CameraInfo, CameraLive } from "@/hooks/useSentinel";
import { formatUtc, useUtcClock } from "@/hooks/useUtcClock";
import type { MotionBox } from "@/lib/engine/motionBoxes";

interface CameraTileProps {
  slot: number;
  camera: CameraInfo;
  live: CameraLive | undefined;
  focused: boolean;
  ready: boolean;
  frameWidth: number;
  frameHeight: number;
  fps: number;
  onFocus: () => void;
  postFrame: (camera: number, frameIndex: number, mediaTime: number, pixels: Float32Array) => void;
  registerBoxListener: (camera: number, listener: ((boxes: MotionBox[]) => void) | null) => void;
  registerSnapshot: (camera: number, provider: (() => string | null) | null) => void;
}

const CYAN = "#00F0FF";
const RED = "#FF2A54";

type VideoWithFrameCallback = HTMLVideoElement & {
  requestVideoFrameCallback?: (callback: (now: number, metadata: { mediaTime: number }) => void) => number;
  cancelVideoFrameCallback?: (handle: number) => void;
};

export function CameraTile({
  slot,
  camera,
  live,
  focused,
  ready,
  frameWidth,
  frameHeight,
  fps,
  onFocus,
  postFrame,
  registerBoxListener,
  registerSnapshot,
}: CameraTileProps) {
  const videoRef = useRef<VideoWithFrameCallback>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const anomalousRef = useRef(false);
  const [failed, setFailed] = useState(false);
  const now = useUtcClock();
  const anomalous = Boolean(live?.anomalous);

  useEffect(() => {
    anomalousRef.current = anomalous;
  }, [anomalous]);

  useEffect(() => setFailed(false), [camera.index, camera.source, camera.streamUrl]);

  // Attach MediaStream for live webcam / USB cameras.
  useEffect(() => {
    if (camera.source !== "webcam") return;
    const video = videoRef.current;
    if (!video || !camera.mediaStream) return;
    video.srcObject = camera.mediaStream;
    void video.play().catch(() => {});
    return () => {
      if (video.srcObject === camera.mediaStream) video.srcObject = null;
    };
  }, [camera.source, camera.mediaStream]);

  // Frame sampling → engine worker. One callback per decoded video frame when supported.
  useEffect(() => {
    if (camera.source !== "ped2") return;
    const video = videoRef.current;
    if (!video || !ready || failed) return;
    const canvas = document.createElement("canvas");
    canvas.width = frameWidth;
    canvas.height = frameHeight;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) return;
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";
    const pixelCount = frameWidth * frameHeight;
    let lastIndex = -1;

    const sample = (mediaTime: number) => {
      if (video.readyState < 2) return;
      const frameIndex = Math.round(mediaTime * fps);
      if (frameIndex === lastIndex) return;
      lastIndex = frameIndex;
      context.drawImage(video, 0, 0, frameWidth, frameHeight);
      const { data } = context.getImageData(0, 0, frameWidth, frameHeight);
      const pixels = new Float32Array(pixelCount);
      for (let p = 0, q = 0; p < pixelCount; p += 1, q += 4) {
        pixels[p] = (0.299 * data[q]! + 0.587 * data[q + 1]! + 0.114 * data[q + 2]!) / 255;
      }
      postFrame(camera.index, frameIndex, mediaTime, pixels);
    };

    if (typeof video.requestVideoFrameCallback === "function") {
      let handle = 0;
      let active = true;
      const onFrame = (_now: number, metadata: { mediaTime: number }) => {
        if (!active) return;
        sample(metadata.mediaTime);
        handle = video.requestVideoFrameCallback!(onFrame);
      };
      handle = video.requestVideoFrameCallback(onFrame);
      return () => {
        active = false;
        video.cancelVideoFrameCallback?.(handle);
      };
    }
    const timer = setInterval(() => {
      if (!video.paused) sample(video.currentTime);
    }, 1000 / fps);
    return () => clearInterval(timer);
  }, [camera.index, camera.source, ready, failed, frameWidth, frameHeight, fps, postFrame]);

  // Webcam / USB camera frames are sampled at a steady `fps` cadence so 24/30 fps jitter never resets the PCA window.
  useEffect(() => {
    if (camera.source !== "webcam") return;
    const video = videoRef.current;
    if (!video || !ready || failed) return;
    const canvas = document.createElement("canvas");
    canvas.width = frameWidth;
    canvas.height = frameHeight;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) return;
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";
    const pixelCount = frameWidth * frameHeight;
    let frameIndex = 0;
    const timer = setInterval(() => {
      if (video.readyState < 2) return;
      context.drawImage(video, 0, 0, frameWidth, frameHeight);
      const { data } = context.getImageData(0, 0, frameWidth, frameHeight);
      const pixels = new Float32Array(pixelCount);
      for (let p = 0, q = 0; p < pixelCount; p += 1, q += 4) {
        pixels[p] = (0.299 * data[q]! + 0.587 * data[q + 1]! + 0.114 * data[q + 2]!) / 255;
      }
      postFrame(camera.index, frameIndex, frameIndex / fps, pixels);
      frameIndex += 1;
    }, 1000 / fps);
    return () => clearInterval(timer);
  }, [camera.index, camera.source, ready, failed, frameWidth, frameHeight, fps, postFrame]);

  // MJPEG gateway frames are drawn at the model's fixed resolution before scoring.
  useEffect(() => {
    if (camera.source !== "rtsp" || camera.connected !== true) return;
    const image = imageRef.current;
    if (!image || !ready || failed) return;
    const canvas = document.createElement("canvas");
    canvas.width = frameWidth;
    canvas.height = frameHeight;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) return;
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";
    let active = true;
    let handle = 0;
    let lastSample = 0;
    let frameIndex = 0;
    const interval = 1000 / fps;
    const sample = (now: number) => {
      if (!active) return;
      if (now - lastSample >= interval && image.complete && image.naturalWidth > 0) {
        lastSample = now;
        context.drawImage(image, 0, 0, frameWidth, frameHeight);
        const { data } = context.getImageData(0, 0, frameWidth, frameHeight);
        const pixels = new Float32Array(frameWidth * frameHeight);
        for (let p = 0, q = 0; p < pixels.length; p += 1, q += 4) {
          pixels[p] = (0.299 * data[q]! + 0.587 * data[q + 1]! + 0.114 * data[q + 2]!) / 255;
        }
        postFrame(camera.index, frameIndex, frameIndex / fps, pixels);
        frameIndex += 1;
      }
      handle = requestAnimationFrame(sample);
    };
    handle = requestAnimationFrame(sample);
    return () => {
      active = false;
      cancelAnimationFrame(handle);
    };
  }, [camera.index, camera.source, camera.connected, ready, failed, frameWidth, frameHeight, fps, postFrame]);

  // Motion boxes drawn imperatively (up to 10×/s) without React re-renders.
  useEffect(() => {
    const canvas = overlayRef.current;
    if (!canvas) return;
    const resize = () => {
      const ratio = window.devicePixelRatio || 1;
      canvas.width = Math.round(canvas.clientWidth * ratio);
      canvas.height = Math.round(canvas.clientHeight * ratio);
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    registerBoxListener(camera.index, (boxes) => {
      const context = canvas.getContext("2d");
      if (!context) return;
      const { width, height } = canvas;
      context.clearRect(0, 0, width, height);
      const color = anomalousRef.current ? RED : CYAN;
      context.lineWidth = Math.max(1.5, width / 320);
      context.strokeStyle = color;
      context.shadowColor = color;
      context.shadowBlur = 8;
      for (const [x, y, w, h] of boxes) {
        context.strokeRect(x * width, y * height, w * width, h * height);
      }
    });
    return () => {
      registerBoxListener(camera.index, null);
      observer.disconnect();
    };
  }, [camera.index, registerBoxListener]);

  useEffect(() => {
    const thumbnail = document.createElement("canvas");
    thumbnail.width = 144;
    thumbnail.height = 96;
    registerSnapshot(camera.index, () => {
      const context = thumbnail.getContext("2d");
      const source = camera.source === "rtsp" ? imageRef.current : videoRef.current;
      if (!source || !context) return null;
      if (source instanceof HTMLVideoElement && source.readyState < 2) return null;
      if (source instanceof HTMLImageElement && (!source.complete || source.naturalWidth === 0)) return null;
      context.drawImage(source, 0, 0, thumbnail.width, thumbnail.height);
      return thumbnail.toDataURL("image/jpeg", 0.7);
    });
    return () => registerSnapshot(camera.index, null);
  }, [camera.index, camera.source, registerSnapshot]);

  const zText = live?.z === null || live?.z === undefined ? "—" : live.z.toFixed(2);
  const labelText = live?.label === null || live?.label === undefined ? "—" : live.label === -1 ? "−1" : `C${live.label + 1}`;

  return (
    <article
      aria-label={`${camera.label}${anomalous ? ", anomaly detected" : ""}`}
      className={`group relative flex min-w-0 flex-col overflow-hidden rounded-lg border bg-black transition-[border-color,box-shadow] duration-300 ${
        anomalous
          ? "border-sentinel-red shadow-[0_0_0_1px_rgb(255_42_84/0.6),0_0_28px_-4px_rgb(255_42_84/0.6)]"
          : focused
            ? "border-sentinel-cyan/60"
            : "border-white/10"
      }`}
    >
      <button
        type="button"
        onClick={onFocus}
        aria-pressed={focused}
        aria-label={`Focus ${camera.label} (slot ${slot + 1})`}
        className="absolute inset-0 z-20 cursor-pointer focus-visible:outline-offset-[-3px]"
      />
      <div className="flex items-center justify-between bg-[#060a14] px-2.5 py-1.5 font-mono text-[0.62rem] uppercase tracking-[0.12em]">
        <span className="text-[#9fb0cf]">
          CCTV<span className="hidden sm:inline"> · Grayscale</span>
          {camera.source === "rtsp" ? <span className="ml-2 text-sentinel-cyan">· {camera.people?.length ?? 0} persons</span> : null}
        </span>
        <span className={anomalous ? "text-sentinel-red" : "text-sentinel-cyan"}>{camera.label}</span>
      </div>

      <div className="relative aspect-[3/2]">
        {failed ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#05080f] text-center text-xs text-[#9fb0cf]">
            <Icon name="alert" className="size-5 text-sentinel-red" />
            Feed unavailable
          </div>
        ) : (
          camera.source === "rtsp" ? (
            <img
              ref={imageRef}
              key={camera.streamUrl}
              crossOrigin="anonymous"
              src={camera.streamUrl}
              onError={() => setFailed(true)}
              className="absolute inset-0 size-full object-cover"
              alt={`${camera.label} live RTSP camera feed`}
            />
          ) : camera.source === "webcam" ? (
            <video
              ref={videoRef}
              key={`webcam-${camera.index}`}
              autoPlay
              muted
              playsInline
              onError={() => setFailed(true)}
              className="absolute inset-0 size-full object-cover"
              aria-label={`${camera.label} live webcam feed`}
            />
          ) : (
            <video
              ref={videoRef}
              key={camera.video}
              src={camera.video}
              poster={camera.poster}
              autoPlay
              muted
              loop
              playsInline
              preload="auto"
              onError={() => setFailed(true)}
              className="absolute inset-0 size-full object-cover"
              aria-label={`${camera.label} UCSD Ped2 demo feed, ${camera.clipId}`}
            />
          )
        )}
        {camera.source === "rtsp" && camera.connected !== true && !failed ? (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/55 font-mono text-xs text-white/80">
            Connecting to camera…
          </div>
        ) : null}
        <canvas ref={overlayRef} aria-hidden="true" className="pointer-events-none absolute inset-0 size-full" />
        {camera.source === "rtsp" && ((camera.people?.length ?? 0) > 0 || (camera.zones?.length ?? 0) > 0) ? (
          <svg viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true" className="pointer-events-none absolute inset-0 size-full">
            {camera.zones?.map((zone) => (
              <g key={zone.id}>
                <polygon points={zone.points.map(([x, y]) => `${x},${y}`).join(" ")} fill="#f5c542" fillOpacity=".08" stroke="#f5c542" strokeWidth=".005" strokeDasharray=".015 .01" />
                <text x={zone.points[0]?.[0] ?? 0} y={zone.points[0]?.[1] ?? 0} fill="#ffe28a" stroke="#07101e" strokeWidth=".004" paintOrder="stroke" fontSize=".035" fontFamily="monospace">
                  {zone.name}
                </text>
              </g>
            ))}
            {(camera.people ?? []).map((person) => {
              const [x, y, width, height] = person.bbox;
              return (
                <g key={person.id}>
                  <rect x={x} y={y} width={width} height={height} fill="none" stroke="#8ff0ff" strokeWidth=".006" />
                  <text x={x} y={Math.max(0.04, y - 0.01)} fill="#8ff0ff" stroke="#07101e" strokeWidth=".004" paintOrder="stroke" fontSize=".04" fontFamily="monospace">
                    P{person.id}{person.direction ? ` · ${person.direction}` : ""}
                  </text>
                </g>
              );
            })}
          </svg>
        ) : null}
        <div className="cctv-scanlines pointer-events-none absolute inset-0" />
        <span className="pointer-events-none absolute left-2 top-2 rounded bg-black/60 px-1.5 py-0.5 font-mono text-[0.6rem] tabular-nums text-white/85">
          {now ? formatUtc(now, false) : "—"}
        </span>
        <span className="pointer-events-none absolute right-2 top-2 flex items-center gap-1 rounded bg-black/60 px-1.5 py-0.5 font-mono text-[0.6rem] text-white/85">
          <span className="size-1.5 rounded-full bg-sentinel-red motion-safe:animate-blink" aria-hidden="true" />
          {camera.source === "ped2" ? "REC" : "LIVE"}
        </span>
        {anomalous ? (
          <p
            role="status"
            className="pointer-events-none absolute inset-x-0 bottom-0 truncate bg-sentinel-red/90 px-1 py-1 text-center font-mono text-[0.58rem] font-semibold uppercase tracking-[0.1em] text-white sm:text-[0.68rem] sm:tracking-[0.14em]"
          >
            Anomaly<span className="hidden sm:inline"> detected</span> · {camera.label}
          </p>
        ) : null}
      </div>

      <div className="flex items-center justify-between gap-2 bg-[#060a14] px-2.5 py-1.5 font-mono text-[0.62rem] tabular-nums">
        <span className="text-[#7f8fae]">{camera.source === "rtsp" ? "RTSP · LIVE" : camera.source === "webcam" ? "WEBCAM · LIVE" : camera.clipId}</span>
        <span className="flex items-center gap-2.5">
          <span className="text-[#7f8fae]">
            z <span className={anomalous ? "text-sentinel-red" : "text-white"}>{zText}</span>
          </span>
          <span className={`rounded px-1.5 py-px ${anomalous ? "bg-sentinel-red/20 text-sentinel-red" : "bg-sentinel-cyan/10 text-sentinel-cyan"}`}>
            {labelText}
          </span>
        </span>
      </div>
    </article>
  );
}
