/** Schema of public/pca_weights.json (written by scripts/export_pca_weights.py). */
export interface PcaWeightsJson {
  version: number;
  source: string;
  method: string;
  frame: { width: number; height: number; fps: number; window: number; stride: number };
  features: {
    dimension: number;
    gridCols: number;
    gridRows: number;
    hogBins: number;
    flowBins: number;
    motionThreshold: number;
    lkRegularisation: number;
    families: { key: string; label: string; dims: number }[];
  };
  scaler: { mean: number[]; scale: number[] };
  pca: { components: number; retainedVariance: number; explainedRatio: number[]; cumulative: number[]; basis: number[][] };
  hdbscan: {
    minClusterSize: number;
    minSamples: number;
    neighbors: number;
    clusters: number;
    baselineNoise: number;
    points: number[][];
    labels: number[];
  };
  calibration: { median: number; scale: number; zThreshold: number };
  reconstruction: { median: number; scale: number };
  baseline3d: [number, number, number, number][];
  centroids3d: [number, number, number][];
}

let cached: Promise<PcaWeightsJson> | null = null;

/** Fetch the exported routine model once per page load. */
export function loadWeights(url = "/pca_weights.json"): Promise<PcaWeightsJson> {
  if (!cached) {
    cached = fetch(url).then(async (response) => {
      if (!response.ok) throw new Error(`Could not load PCA weights (HTTP ${response.status}).`);
      const json = (await response.json()) as PcaWeightsJson;
      if (json.version !== 1 || json.scaler.mean.length !== json.features.dimension) {
        throw new Error("PCA weights file has an unexpected format.");
      }
      return json;
    });
    cached.catch(() => {
      cached = null;
    });
  }
  return cached;
}
