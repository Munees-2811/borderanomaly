/** Types mirroring the JSON contract of api/analyze.py and api/benchmark.py. */

export type SegmentRole = "routine" | "anomalous";
export type SourceKind = "dataset" | "upload";
export type BaselineSource = "ped2-train" | "reference" | "self";

/** Inclusive [startFrame, endFrame] pair. */
export type FrameRange = [number, number];

export interface AnalysisParams {
  window: number;
  stride: number;
  varianceThreshold: number;
  /** HDBSCAN minimum cluster size. */
  minClusterSize: number;
  zThreshold: number;
}

export interface TimeRange {
  startSec: number;
  endSec: number;
}

export interface SegmentResult extends TimeRange {
  index: number;
  startFrame: number;
  endFrame: number;
  /** Routine cluster id, or -1 for an anomalous outlier. */
  cluster: number;
  nearestCluster: number;
  pc: number[];
  distance: number;
  zscore: number;
  anomalous: boolean;
  reconstructionError: number;
}

export interface ClusterResult {
  id: number;
  /** Routine segments in this HDBSCAN cluster. */
  size: number;
  share: number;
  /** Monitored segments assigned to this cluster (not outliers). */
  monitoredSize: number;
  /** Outlier segments whose nearest routine cluster is this one. */
  nearestFlagged: number;
}

export interface AnomalyEvent extends TimeRange {
  id: number;
  segments: number[];
  peakScore: number;
}

export interface BinaryMetrics {
  tp: number;
  fp: number;
  fn: number;
  tn: number;
  precision: number | null;
  recall: number | null;
  f1: number | null;
  accuracy: number | null;
  falsePositiveRate: number | null;
}

export interface Evaluation extends BinaryMetrics {
  frameAuc: number | null;
  truthRanges: FrameRange[];
  predictedRanges: FrameRange[];
  anomalousFrames: number;
}

export interface FeatureFamilySummary {
  key: string;
  label: string;
  dims: number;
}

export interface PcaSummary {
  inputDim: number;
  components: number;
  explainedRatio: number[];
  cumulative: number[];
  retainedVariance: number;
  anomalyRelevantRetention: number | null;
  compressionRatio: number;
  loadings: { component: number; families: { key: string; share: number }[] }[];
}

export interface AnalysisResult {
  meta: {
    source: SourceKind;
    clipId?: string;
    fps: number;
    frameCount: number;
    width: number;
    height: number;
    durationSec: number;
    windowFrames: number;
    strideFrames: number;
    segmentCount: number;
    processingMs: number;
  };
  params: AnalysisParams;
  features: { dimension: number; families: FeatureFamilySummary[] };
  baselineSource: BaselineSource;
  pca: PcaSummary;
  clustering: {
    method: "HDBSCAN";
    clusters: ClusterResult[];
    clusterCount: number;
    minClusterSize: number;
    minSamples: number;
    neighbors: number;
    baselineSegments: number;
    baselineNoise: number;
    outlierSegments: number;
    distanceMedian: number;
    distanceScale: number;
  };
  segments: SegmentResult[];
  baselinePoints: number[][];
  baselineLabels: number[];
  events: AnomalyEvent[];
  evaluation?: Evaluation;
}

export interface BenchmarkClip extends BinaryMetrics {
  clipId: string;
  frames: number;
  anomalousFrames: number;
  frameAuc: number | null;
}

export interface RocPoint {
  fpr: number;
  tpr: number;
  threshold: number | null;
}

export interface BenchmarkResult extends BinaryMetrics {
  dataset: string;
  method: string;
  baselineNoise: number;
  params: AnalysisParams;
  components: number;
  retainedVariance: number;
  clusters: number;
  trainClips: number;
  trainFrames: number;
  trainSegments: number;
  testClips: number;
  testFrames: number;
  anomalousFrames: number;
  frameAuc: number | null;
  roc: RocPoint[];
  clips: BenchmarkClip[];
  processingMs?: number;
}

export interface FramePayload {
  data: string;
  width: number;
  height: number;
  count: number;
  fps: number;
}

/** Normalised [x, y, width, height] box in 0..1 frame coordinates. */
export type NormalisedBox = [number, number, number, number];

export interface DatasetClip {
  id: string;
  slug: string;
  frames: number;
  fps: number;
  durationSec: number;
  anomalousFrames: number;
  posterFrame: number;
  posterBoxes: NormalisedBox[];
  truthRanges: FrameRange[];
  video: string;
  poster: string;
  boxes: string;
}

export interface DatasetCatalog {
  dataset: string;
  fps: number;
  nativeWidth: number;
  nativeHeight: number;
  trainClips: number;
  trainFrames: number;
  testClips: number;
  testFrames: number;
  clips: DatasetClip[];
}

export const DEFAULT_PARAMS: AnalysisParams = {
  window: 8,
  stride: 2,
  varianceThreshold: 0.9,
  minClusterSize: 25,
  zThreshold: 3,
};
