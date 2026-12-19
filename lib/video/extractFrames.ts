import { deflateToBase64 } from "../codec";
import type { FramePayload } from "../types";

/** Analysis resolution — must stay within api/_lib/codec.py MAX_PIXELS. */
export const ANALYSIS_WIDTH = 128;
export const ANALYSIS_HEIGHT = 72;
/** Upper bound on frames sent per request; keeps the payload well under Vercel's 4.5 MB body limit. */
export const MAX_ANALYSIS_FRAMES = 200;
export const SAMPLING_RATES = [2, 4, 6, 8, 10] as const;
export type SamplingRate = (typeof SAMPLING_RATES)[number];

export interface ExtractionProgress {
  done: number;
  total: number;
}

export interface ExtractionResult {
  payload: FramePayload;
  analyzedSeconds: number;
  sourceSeconds: number;
  compressedBytes: number;
}

export class VideoDecodeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "VideoDecodeError";
  }
}

function waitForEvent(target: HTMLVideoElement, event: "loadedmetadata" | "seeked" | "loadeddata", signal?: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const cleanup = () => {
      target.removeEventListener(event, onEvent);
      target.removeEventListener("error", onError);
      signal?.removeEventListener("abort", onAbort);
    };
    const onEvent = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new VideoDecodeError("This video format cannot be decoded by your browser. Try an MP4 (H.264) or WebM file."));
    };
    const onAbort = () => {
      cleanup();
      reject(new DOMException("Extraction cancelled", "AbortError"));
    };
    target.addEventListener(event, onEvent, { once: true });
    target.addEventListener("error", onError, { once: true });
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

/** Read a video's duration without decoding frames. */
export async function probeDuration(url: string): Promise<number> {
  const video = document.createElement("video");
  video.preload = "metadata";
  video.muted = true;
  video.src = url;
  try {
    await waitForEvent(video, "loadedmetadata");
    return Number.isFinite(video.duration) ? video.duration : 0;
  } finally {
    video.removeAttribute("src");
    video.load();
  }
}

/**
 * Decode a local video in the browser and sample grayscale frames at a fixed rate.
 * Frames are centre-cropped to 16:9 and downscaled to ANALYSIS_WIDTH × ANALYSIS_HEIGHT.
 * The original video never leaves the device — only the compressed grayscale stack is sent.
 */
export async function extractFrames(
  url: string,
  fps: SamplingRate,
  onProgress: (progress: ExtractionProgress) => void,
  signal?: AbortSignal,
): Promise<ExtractionResult> {
  const video = document.createElement("video");
  video.preload = "auto";
  video.muted = true;
  video.playsInline = true;
  video.crossOrigin = "anonymous";
  video.src = url;

  try {
    await waitForEvent(video, "loadedmetadata", signal);
    if (video.readyState < 2) await waitForEvent(video, "loadeddata", signal);

    const sourceSeconds = Number.isFinite(video.duration) ? video.duration : 0;
    if (sourceSeconds <= 0 || video.videoWidth === 0) {
      throw new VideoDecodeError("The video has no readable duration or picture.");
    }

    const total = Math.min(MAX_ANALYSIS_FRAMES, Math.floor(sourceSeconds * fps));
    if (total < 12) {
      throw new VideoDecodeError("The clip is too short. Provide at least a few seconds of footage.");
    }

    const canvas = document.createElement("canvas");
    canvas.width = ANALYSIS_WIDTH;
    canvas.height = ANALYSIS_HEIGHT;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) throw new VideoDecodeError("Canvas 2D rendering is unavailable in this browser.");

    const targetAspect = ANALYSIS_WIDTH / ANALYSIS_HEIGHT;
    const sourceAspect = video.videoWidth / video.videoHeight;
    const cropWidth = sourceAspect > targetAspect ? video.videoHeight * targetAspect : video.videoWidth;
    const cropHeight = sourceAspect > targetAspect ? video.videoHeight : video.videoWidth / targetAspect;
    const cropX = (video.videoWidth - cropWidth) / 2;
    const cropY = (video.videoHeight - cropHeight) / 2;

    const pixels = ANALYSIS_WIDTH * ANALYSIS_HEIGHT;
    const stack = new Uint8Array(pixels * total);

    for (let i = 0; i < total; i += 1) {
      if (signal?.aborted) throw new DOMException("Extraction cancelled", "AbortError");
      const time = Math.min(i / fps, sourceSeconds - 0.001);
      if (Math.abs(video.currentTime - time) > 1e-3) {
        const seeked = waitForEvent(video, "seeked", signal);
        video.currentTime = time;
        await seeked;
      }
      context.drawImage(video, cropX, cropY, cropWidth, cropHeight, 0, 0, ANALYSIS_WIDTH, ANALYSIS_HEIGHT);
      const { data } = context.getImageData(0, 0, ANALYSIS_WIDTH, ANALYSIS_HEIGHT);
      const offset = i * pixels;
      for (let p = 0, q = 0; p < pixels; p += 1, q += 4) {
        stack[offset + p] = (data[q]! * 299 + data[q + 1]! * 587 + data[q + 2]! * 114) / 1000;
      }
      onProgress({ done: i + 1, total });
    }

    const encoded = await deflateToBase64(stack);
    return {
      payload: { data: encoded, width: ANALYSIS_WIDTH, height: ANALYSIS_HEIGHT, count: total, fps },
      analyzedSeconds: total / fps,
      sourceSeconds,
      compressedBytes: Math.round((encoded.length * 3) / 4),
    };
  } finally {
    video.removeAttribute("src");
    video.load();
  }
}
