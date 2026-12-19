import type { AnalysisParams, AnalysisResult, BenchmarkResult, FramePayload } from "./types";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function postJson<T>(url: string, body: unknown, signal?: AbortSignal): Promise<T> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    // Non-JSON error bodies fall through to the generic message below.
  }
  if (!response.ok) {
    const message =
      payload && typeof payload === "object" && "error" in payload && typeof payload.error === "string"
        ? payload.error
        : `The analysis service responded with HTTP ${response.status}.`;
    throw new ApiError(message, response.status);
  }
  return payload as T;
}

export function analyzeDatasetClip(clip: string, params: AnalysisParams, signal?: AbortSignal) {
  return postJson<AnalysisResult>("/api/analyze", { source: "dataset", clip, params }, signal);
}

export function analyzeUpload(
  monitor: FramePayload,
  reference: FramePayload | null,
  params: AnalysisParams,
  signal?: AbortSignal,
) {
  return postJson<AnalysisResult>("/api/analyze", { source: "upload", monitor, reference, params }, signal);
}

export function runBenchmark(params: AnalysisParams, signal?: AbortSignal) {
  return postJson<BenchmarkResult>("/api/benchmark", { params }, signal);
}

export async function fetchClipBoxes(url: string, signal?: AbortSignal): Promise<number[][][]> {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new ApiError("Ground-truth boxes could not be loaded.", response.status);
  return (await response.json()) as number[][][];
}
