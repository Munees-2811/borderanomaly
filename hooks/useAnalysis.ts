"use client";

import { useCallback, useEffect, useReducer, useRef } from "react";

import { analyzeDatasetClip, analyzeUpload, runBenchmark } from "@/lib/api";
import { supportsCompressionStreams } from "@/lib/codec";
import { DEFAULT_CLIP_ID, PED2_BENCHMARK, findClip } from "@/lib/dataset";
import {
  extractFrames,
  probeDuration,
  type ExtractionProgress,
  type ExtractionResult,
  type SamplingRate,
} from "@/lib/video/extractFrames";
import {
  DEFAULT_PARAMS,
  type AnalysisParams,
  type AnalysisResult,
  type BenchmarkResult,
  type DatasetClip,
  type SourceKind,
} from "@/lib/types";

/** Combined base64 payload ceiling — keeps requests under Vercel's 4.5 MB function body limit. */
const MAX_PAYLOAD_CHARS = 3_900_000;

export type AnalysisStatus = "idle" | "analyzing" | "extracting" | "done" | "error";
export type VideoRole = "reference" | "monitor";

export interface SelectedVideo {
  file: File;
  url: string;
  durationSec: number;
}

export type PlaybackSource =
  | { kind: "dataset"; clip: DatasetClip }
  | { kind: "video"; url: string; analyzedSeconds: number; sourceSeconds: number };

export interface ExtractionStatus extends ExtractionProgress {
  role: VideoRole;
}

interface BenchmarkState {
  status: "idle" | "running" | "error";
  result: BenchmarkResult;
  live: boolean;
  error: string | null;
}

interface State {
  source: SourceKind;
  clipId: string;
  params: AnalysisParams;
  samplingRate: SamplingRate;
  videos: Record<VideoRole, SelectedVideo | null>;
  status: AnalysisStatus;
  progress: ExtractionStatus | null;
  result: AnalysisResult | null;
  playback: PlaybackSource | null;
  error: string | null;
  runId: number;
  benchmark: BenchmarkState;
}

type Action =
  | { type: "source"; source: SourceKind }
  | { type: "clip"; clipId: string }
  | { type: "params"; params: Partial<AnalysisParams> }
  | { type: "resetParams" }
  | { type: "samplingRate"; rate: SamplingRate }
  | { type: "video"; role: VideoRole; video: SelectedVideo | null }
  | { type: "status"; status: AnalysisStatus }
  | { type: "progress"; progress: ExtractionStatus }
  | { type: "success"; result: AnalysisResult; playback: PlaybackSource }
  | { type: "error"; message: string }
  | { type: "cancelled" }
  | { type: "benchmarkStart" }
  | { type: "benchmarkDone"; result: BenchmarkResult }
  | { type: "benchmarkError"; message: string };

const INITIAL_STATE: State = {
  source: "dataset",
  clipId: DEFAULT_CLIP_ID,
  params: DEFAULT_PARAMS,
  samplingRate: 4,
  videos: { reference: null, monitor: null },
  status: "idle",
  progress: null,
  result: null,
  playback: null,
  error: null,
  runId: 0,
  benchmark: { status: "idle", result: PED2_BENCHMARK, live: false, error: null },
};

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case "source":
      return { ...state, source: action.source, error: null, status: state.result ? "done" : "idle" };
    case "clip":
      return { ...state, clipId: action.clipId, error: null };
    case "params":
      return { ...state, params: { ...state.params, ...action.params } };
    case "resetParams":
      return { ...state, params: DEFAULT_PARAMS, samplingRate: INITIAL_STATE.samplingRate };
    case "samplingRate":
      return { ...state, samplingRate: action.rate };
    case "video": {
      const dropResult = state.playback?.kind === "video";
      return {
        ...state,
        videos: { ...state.videos, [action.role]: action.video },
        error: null,
        result: dropResult ? null : state.result,
        playback: dropResult ? null : state.playback,
        status: dropResult ? "idle" : state.status,
      };
    }
    case "status":
      return { ...state, status: action.status, error: null, progress: action.status === "extracting" ? state.progress : null };
    case "progress":
      return { ...state, progress: action.progress };
    case "success":
      return {
        ...state,
        status: "done",
        result: action.result,
        playback: action.playback,
        progress: null,
        error: null,
        runId: state.runId + 1,
      };
    case "error":
      return { ...state, status: "error", error: action.message, progress: null };
    case "cancelled":
      return { ...state, status: state.result ? "done" : "idle", progress: null };
    case "benchmarkStart":
      return { ...state, benchmark: { ...state.benchmark, status: "running", error: null } };
    case "benchmarkDone":
      return { ...state, benchmark: { status: "idle", result: action.result, live: true, error: null } };
    case "benchmarkError":
      return { ...state, benchmark: { ...state.benchmark, status: "error", error: action.message } };
  }
}

function isAbort(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

function describe(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return "Something went wrong while analysing the footage.";
}

interface CachedExtraction {
  url: string;
  rate: SamplingRate;
  result: ExtractionResult;
}

export function useAnalysis() {
  const [state, dispatch] = useReducer(reducer, INITIAL_STATE);
  const controllerRef = useRef<AbortController | null>(null);
  const benchmarkControllerRef = useRef<AbortController | null>(null);
  const extractionsRef = useRef<Record<VideoRole, CachedExtraction | null>>({ reference: null, monitor: null });
  const urlsRef = useRef<Record<VideoRole, string | null>>({ reference: null, monitor: null });

  useEffect(
    () => () => {
      controllerRef.current?.abort();
      benchmarkControllerRef.current?.abort();
      for (const url of Object.values(urlsRef.current)) if (url) URL.revokeObjectURL(url);
    },
    [],
  );

  const setSource = useCallback((source: SourceKind) => dispatch({ type: "source", source }), []);
  const setClip = useCallback((clipId: string) => dispatch({ type: "clip", clipId }), []);
  const setParams = useCallback((params: Partial<AnalysisParams>) => dispatch({ type: "params", params }), []);
  const resetParams = useCallback(() => dispatch({ type: "resetParams" }), []);
  const setSamplingRate = useCallback((rate: SamplingRate) => dispatch({ type: "samplingRate", rate }), []);

  const selectVideo = useCallback(async (role: VideoRole, file: File | null) => {
    controllerRef.current?.abort();
    const previous = urlsRef.current[role];
    if (previous) URL.revokeObjectURL(previous);
    urlsRef.current[role] = null;
    extractionsRef.current[role] = null;

    if (!file) {
      dispatch({ type: "video", role, video: null });
      return;
    }
    if (!file.type.startsWith("video/")) {
      dispatch({ type: "video", role, video: null });
      dispatch({ type: "error", message: "Please choose a video file (MP4, WebM or MOV)." });
      return;
    }
    const url = URL.createObjectURL(file);
    urlsRef.current[role] = url;
    try {
      const durationSec = await probeDuration(url);
      dispatch({ type: "video", role, video: { file, url, durationSec } });
    } catch (error) {
      URL.revokeObjectURL(url);
      urlsRef.current[role] = null;
      dispatch({ type: "video", role, video: null });
      dispatch({ type: "error", message: describe(error) });
    }
  }, []);

  const cancel = useCallback(() => {
    controllerRef.current?.abort();
    controllerRef.current = null;
    dispatch({ type: "cancelled" });
  }, []);

  const extract = useCallback(
    async (role: VideoRole, video: SelectedVideo, rate: SamplingRate, signal: AbortSignal) => {
      const cached = extractionsRef.current[role];
      if (cached && cached.url === video.url && cached.rate === rate) return cached.result;
      const result = await extractFrames(video.url, rate, (progress) => dispatch({ type: "progress", progress: { ...progress, role } }), signal);
      extractionsRef.current[role] = { url: video.url, rate, result };
      return result;
    },
    [],
  );

  const run = useCallback(async () => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    const { signal } = controller;

    try {
      if (state.source === "dataset") {
        const clip = findClip(state.clipId);
        if (!clip) throw new Error("Select a dataset clip first.");
        dispatch({ type: "status", status: "analyzing" });
        const result = await analyzeDatasetClip(clip.id, state.params, signal);
        if (signal.aborted) return;
        dispatch({ type: "success", result, playback: { kind: "dataset", clip } });
        return;
      }

      const monitor = state.videos.monitor;
      if (!monitor) {
        dispatch({ type: "error", message: "Choose the footage to monitor first." });
        return;
      }
      if (!supportsCompressionStreams()) {
        dispatch({
          type: "error",
          message: "This browser lacks CompressionStream support. Please use a current version of Chrome, Edge, Firefox or Safari.",
        });
        return;
      }

      dispatch({ type: "status", status: "extracting" });
      const reference = state.videos.reference
        ? await extract("reference", state.videos.reference, state.samplingRate, signal)
        : null;
      const monitored = await extract("monitor", monitor, state.samplingRate, signal);

      const payloadChars = monitored.payload.data.length + (reference?.payload.data.length ?? 0);
      if (payloadChars > MAX_PAYLOAD_CHARS) {
        dispatch({
          type: "error",
          message: "This footage is too detailed to send in one request. Lower the sampling rate or use shorter clips.",
        });
        return;
      }

      dispatch({ type: "status", status: "analyzing" });
      const result = await analyzeUpload(monitored.payload, reference?.payload ?? null, state.params, signal);
      if (signal.aborted) return;
      dispatch({
        type: "success",
        result,
        playback: {
          kind: "video",
          url: monitor.url,
          analyzedSeconds: monitored.analyzedSeconds,
          sourceSeconds: monitored.sourceSeconds,
        },
      });
    } catch (error) {
      if (isAbort(error)) return;
      dispatch({ type: "error", message: describe(error) });
    } finally {
      if (controllerRef.current === controller) controllerRef.current = null;
    }
  }, [extract, state.clipId, state.params, state.samplingRate, state.source, state.videos]);

  const evaluateBenchmark = useCallback(async () => {
    benchmarkControllerRef.current?.abort();
    const controller = new AbortController();
    benchmarkControllerRef.current = controller;
    dispatch({ type: "benchmarkStart" });
    try {
      const result = await runBenchmark(state.params, controller.signal);
      dispatch({ type: "benchmarkDone", result });
    } catch (error) {
      if (isAbort(error)) return;
      dispatch({ type: "benchmarkError", message: describe(error) });
    } finally {
      if (benchmarkControllerRef.current === controller) benchmarkControllerRef.current = null;
    }
  }, [state.params]);

  const busy = state.status === "extracting" || state.status === "analyzing";

  return {
    state,
    busy,
    setSource,
    setClip,
    setParams,
    resetParams,
    setSamplingRate,
    selectVideo,
    run,
    cancel,
    evaluateBenchmark,
  };
}
