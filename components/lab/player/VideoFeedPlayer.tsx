"use client";

import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from "react";

import { fetchClipBoxes } from "@/lib/api";
import type { FrameRange, NormalisedBox } from "@/lib/types";

import { FeedFrame, type TruthOverlay } from "./FeedFrame";
import { TIME_REPORT_INTERVAL, type PlayerHandle } from "./types";

export interface GroundTruthSource {
  fps: number;
  ranges: FrameRange[];
  boxesUrl: string;
}

interface VideoFeedPlayerProps {
  ref?: Ref<PlayerHandle>;
  url: string;
  cameraLabel: string;
  aspect: number;
  /** Playback is limited to the analysed portion of the clip. */
  duration: number;
  modelAnomalous: boolean;
  cluster: number | null;
  groundTruth?: GroundTruthSource;
  onTime: (seconds: number) => void;
}

export function VideoFeedPlayer({
  ref,
  url,
  cameraLabel,
  aspect,
  duration,
  modelAnomalous,
  cluster,
  groundTruth,
  onTime,
}: VideoFeedPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const lastReportRef = useRef(-1);
  const onTimeRef = useRef(onTime);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [boxes, setBoxes] = useState<number[][][] | null>(null);
  const [showTruth, setShowTruth] = useState(true);

  useEffect(() => {
    onTimeRef.current = onTime;
  }, [onTime]);

  const report = useCallback((seconds: number, force = false) => {
    if (force || Math.abs(seconds - lastReportRef.current) >= TIME_REPORT_INTERVAL) {
      lastReportRef.current = seconds;
      setTime(seconds);
      onTimeRef.current(seconds);
    }
  }, []);

  useEffect(() => {
    report(0, true);
  }, [url, report]);

  const boxesUrl = groundTruth?.boxesUrl;
  useEffect(() => {
    setBoxes(null);
    if (!boxesUrl) return;
    const controller = new AbortController();
    fetchClipBoxes(boxesUrl, controller.signal)
      .then(setBoxes)
      .catch(() => setBoxes([]));
    return () => controller.abort();
  }, [boxesUrl]);

  useEffect(() => {
    if (!playing) return;
    const video = videoRef.current;
    if (!video) return;
    let frame = 0;
    const tick = () => {
      if (video.currentTime >= duration) {
        video.pause();
        video.currentTime = duration;
        report(duration, true);
        return;
      }
      report(video.currentTime);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, duration, report]);

  useImperativeHandle(
    ref,
    () => ({
      seek: (seconds: number) => {
        const video = videoRef.current;
        if (!video) return;
        const clamped = Math.min(Math.max(seconds, 0), duration);
        video.currentTime = clamped;
        report(clamped, true);
      },
      pause: () => videoRef.current?.pause(),
    }),
    [duration, report],
  );

  const truth = useMemo<TruthOverlay | null>(() => {
    if (!groundTruth) return null;
    const frame = Math.min(Math.floor(time * groundTruth.fps), Math.round(duration * groundTruth.fps) - 1);
    const anomalous = groundTruth.ranges.some(([start, end]) => frame >= start && frame <= end);
    const frameBoxes = (boxes?.[frame] ?? []) as NormalisedBox[];
    return { anomalous, boxes: frameBoxes };
  }, [groundTruth, time, boxes, duration]);

  const toggle = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      if (video.currentTime >= duration - 0.05) video.currentTime = 0;
      void video.play().catch(() => setPlaying(false));
    } else {
      video.pause();
    }
  };

  return (
    <FeedFrame
      cameraLabel={cameraLabel}
      aspect={aspect}
      time={time}
      duration={duration}
      modelAnomalous={modelAnomalous}
      cluster={cluster}
      truth={truth}
      showTruth={showTruth}
      onToggleTruth={() => setShowTruth((value) => !value)}
      playing={playing}
      onToggle={toggle}
    >
      <video
        ref={videoRef}
        src={url}
        muted
        playsInline
        preload="auto"
        className="absolute inset-0 size-full object-cover"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onSeeked={(event) => report(event.currentTarget.currentTime, true)}
        aria-label={cameraLabel}
      />
    </FeedFrame>
  );
}
